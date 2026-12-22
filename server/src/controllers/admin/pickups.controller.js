import { Pickup } from '../../models/Pickup.js';
import { Delivery } from '../../models/Delivery.js';
import { Donation } from '../../models/Donation.js';
import { DONATION_STATUS, DONATION_STATUS_LABELS, NOTIFICATION_TYPES } from '../../config/constants.js';
import { asyncHandler, ok, buildMeta, parsePagination, escapeRegex } from '../../utils/response.js';
import { ApiError } from '../../utils/errors.js';
import { toCalendarDate, calendarDaysFromToday } from '../../utils/helpers.js';
import { serializePickup, serializeDelivery } from '../../utils/serializers.js';
import { pushStatus, notifyDonorStatus } from '../../services/donation.service.js';
import { logAdminAction } from '../../services/audit.service.js';
import { notifyNgoOwner } from '../../services/notification.service.js';

function dateLabel(value) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/* ------------------------------------------------------------------ */
/* Pickups                                                             */
/* ------------------------------------------------------------------ */

export const listPickups = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 100 });
  const { status, search } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ 'addressSnapshot.city': rx }, { 'addressSnapshot.line1': rx }, { contactName: rx }];
  }

  const [pickups, total] = await Promise.all([
    Pickup.find(filter).sort({ scheduledDate: -1 }).skip(skip).limit(limit),
    Pickup.countDocuments(filter),
  ]);

  const [donations, ngos, deliveries, statusRows] = await Promise.all([
    Donation.find({ _id: { $in: pickups.map((p) => p.donation) } }).select('code status totalQuantity itemCount'),
    (async () => {
      const { Ngo } = await import('../../models/Ngo.js');
      return Ngo.find({ _id: { $in: pickups.map((p) => p.ngo) } }).select('orgName location');
    })(),
    Delivery.find({ pickup: { $in: pickups.map((p) => p._id) } }),
    Pickup.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const donationMap = new Map(donations.map((d) => [String(d._id), d]));
  const ngoMap = new Map(ngos.map((n) => [String(n._id), n]));
  const deliveryMap = new Map(deliveries.map((d) => [String(d.pickup), serializeDelivery(d)]));
  const counts = { all: 0 };
  for (const row of statusRows) {
    counts[row._id] = row.count;
    counts.all += row.count;
  }

  const items = pickups
    .map((p) => {
      const donation = donationMap.get(String(p.donation));
      const ngo = ngoMap.get(String(p.ngo));
      return {
        ...serializePickup(p),
        donation: donation
          ? {
              id: String(donation._id),
              code: donation.code,
              status: donation.status,
              statusLabel: DONATION_STATUS_LABELS[donation.status] || donation.status,
              totalQuantity: donation.totalQuantity,
              itemCount: donation.itemCount,
            }
          : null,
        ngo: ngo ? { id: String(ngo._id), orgName: ngo.orgName, city: ngo.location?.city || '' } : null,
        delivery: deliveryMap.get(String(p._id)) || null,
      };
    })
    .filter((p) => {
      if (!search) return true;
      const rx = new RegExp(escapeRegex(search), 'i');
      return rx.test(p.donation?.code || '') || rx.test(p.ngo?.orgName || '') || rx.test(p.contactName || '');
    });

  return ok(res, { pickups: items, counts }, { meta: buildMeta(total, page, limit) });
});

export const reschedulePickup = asyncHandler(async (req, res) => {
  const pickup = await Pickup.findById(req.params.id).populate('donation').populate('ngo');
  if (!pickup) throw ApiError.notFound('Pickup not found.');
  if (!['scheduled', 'rescheduled'].includes(pickup.status)) {
    throw ApiError.conflict('Only upcoming pickups can be rescheduled.', 'PICKUP_CLOSED');
  }
  const lead = calendarDaysFromToday(req.body.scheduledDate);
  if (lead < 0) throw ApiError.validation([{ field: 'scheduledDate', message: 'The pickup date cannot be in the past.' }]);
  if (lead > 60) throw ApiError.validation([{ field: 'scheduledDate', message: 'Choose a pickup date within the next 60 days.' }]);

  const previous = `${dateLabel(pickup.scheduledDate)}, ${pickup.slot}`;
  pickup.scheduledDate = toCalendarDate(req.body.scheduledDate);
  pickup.slot = req.body.slot;
  pickup.status = 'rescheduled';
  pickup.rescheduleCount = (pickup.rescheduleCount || 0) + 1;
  pickup.history.push({
    status: 'rescheduled',
    at: new Date(),
    by: req.user._id,
    byRole: 'admin',
    note: `Rescheduled by WearAgain team from ${previous} to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}. Note: ${req.body.note}`,
  });
  await pickup.save();

  if (pickup.donation) {
    pushStatus(pickup.donation, DONATION_STATUS.PICKUP_SCHEDULED, {
      by: req.user._id,
      byRole: 'admin',
      note: `WearAgain team rescheduled pickup to ${dateLabel(req.body.scheduledDate)} (${req.body.slot}). Note: ${req.body.note}`,
    });
    await pickup.donation.save();

    await notifyDonorStatus(pickup.donation, {
      type: NOTIFICATION_TYPES.PICKUP_RESCHEDULED,
      title: 'Your pickup has been rescheduled',
      message: `Donation ${pickup.donation.code}: pickup moved from ${previous} to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot} by the WearAgain team. Reason: ${req.body.note}`,
      link: '/donor/tracking',
    });
    if (pickup.ngo) {
      await notifyNgoOwner(pickup.ngo, {
        type: NOTIFICATION_TYPES.PICKUP_RESCHEDULED,
        title: 'Pickup rescheduled by WearAgain team',
        message: `Pickup for ${pickup.donation.code} moved from ${previous} to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}. Note: ${req.body.note}`,
        link: '/ngo/pickups',
        meta: { donationId: String(pickup.donation._id) },
      });
    }
  }

  await logAdminAction(req, {
    action: 'pickup.reschedule',
    entityType: 'Pickup',
    entityId: pickup._id,
    description: `Rescheduled pickup for ${pickup.donation?.code || 'donation'} from ${previous} to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}.`,
    metadata: { from: previous, to: `${dateLabel(req.body.scheduledDate)}, ${req.body.slot}`, note: req.body.note },
  });

  return ok(
    res,
    { pickup: serializePickup(pickup) },
    { message: `Pickup rescheduled to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}. Donor and NGO have been notified.` },
  );
});

/* ------------------------------------------------------------------ */
/* Deliveries                                                          */
/* ------------------------------------------------------------------ */

export const listDeliveries = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 100 });
  const { status, search } = req.query;
  const filter = {};
  if (status) filter.status = status;

  const [deliveries, total, statusRows] = await Promise.all([
    Delivery.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Delivery.countDocuments(filter),
    Delivery.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const [donations, ngos] = await Promise.all([
    Donation.find({ _id: { $in: deliveries.map((d) => d.donation) } }).select('code status totalQuantity'),
    (async () => {
      const { Ngo } = await import('../../models/Ngo.js');
      return Ngo.find({ _id: { $in: deliveries.map((d) => d.ngo) } }).select('orgName location');
    })(),
  ]);
  const donationMap = new Map(donations.map((d) => [String(d._id), d]));
  const ngoMap = new Map(ngos.map((n) => [String(n._id), n]));
  const counts = { all: 0 };
  for (const row of statusRows) {
    counts[row._id] = row.count;
    counts.all += row.count;
  }

  const items = deliveries
    .map((d) => {
      const donation = donationMap.get(String(d.donation));
      const ngo = ngoMap.get(String(d.ngo));
      return {
        ...serializeDelivery(d),
        donation: donation
          ? {
              id: String(donation._id),
              code: donation.code,
              status: donation.status,
              statusLabel: DONATION_STATUS_LABELS[donation.status] || donation.status,
              totalQuantity: donation.totalQuantity,
            }
          : null,
        ngo: ngo ? { id: String(ngo._id), orgName: ngo.orgName, city: ngo.location?.city || '' } : null,
      };
    })
    .filter((d) => {
      if (!search) return true;
      const rx = new RegExp(escapeRegex(search), 'i');
      return rx.test(d.donation?.code || '') || rx.test(d.ngo?.orgName || '');
    });

  return ok(res, { deliveries: items, counts }, { meta: buildMeta(total, page, limit) });
});

const DELIVERY_TO_DONATION = {
  in_transit: DONATION_STATUS.IN_TRANSIT,
  delivered: DONATION_STATUS.DELIVERED,
  pending: DONATION_STATUS.PICKED_UP,
};

export const updateDelivery = asyncHandler(async (req, res) => {
  const delivery = await Delivery.findById(req.params.id).populate('donation').populate('ngo');
  if (!delivery) throw ApiError.notFound('Delivery record not found.');
  const { status: target, note } = req.body;
  if (delivery.status === target) throw ApiError.conflict(`This delivery is already marked as ${target.replace('_', ' ')}.`, 'NO_CHANGE');
  if (delivery.status === 'delivered') throw ApiError.conflict('A delivered record cannot be changed.', 'INVALID_DELIVERY_STATE');
  if (delivery.donation && [DONATION_STATUS.COMPLETED, DONATION_STATUS.CANCELLED].includes(delivery.donation.status)) {
    throw ApiError.conflict('The linked donation is already closed.', 'INVALID_STATE');
  }

  const now = new Date();
  const previous = delivery.status;
  delivery.status = target;
  if (target === 'in_transit') delivery.dispatchedAt = delivery.dispatchedAt || now;
  if (target === 'delivered') {
    delivery.deliveredAt = now;
    delivery.receivedBy = delivery.receivedBy || `WearAgain admin (${req.user.name})`;
    delivery.receivedQuantity = delivery.receivedQuantity ?? delivery.donation?.totalQuantity ?? null;
    delivery.issue = '';
  }
  if (target === 'issue') {
    delivery.issue = note;
  } else if (previous === 'issue') {
    delivery.issue = '';
  }
  delivery.notes = note;
  delivery.history.push({ status: target, at: now, by: req.user._id, byRole: 'admin', note: `Marked ${target.replace('_', ' ')} by WearAgain team: ${note}` });
  await delivery.save();

  if (delivery.donation) {
    const donation = delivery.donation;
    const targetDonationStatus = DELIVERY_TO_DONATION[target];
    if (targetDonationStatus && donation.status !== targetDonationStatus && ![DONATION_STATUS.COMPLETED, DONATION_STATUS.CANCELLED].includes(donation.status)) {
      pushStatus(donation, targetDonationStatus, {
        by: req.user._id,
        byRole: 'admin',
        note: `Delivery status updated to ${target.replace('_', ' ')} by WearAgain team.${note ? ` ${note}` : ''}`,
      });
      await donation.save();

      const titles = {
        pending: 'Delivery reset to pending',
        in_transit: 'Your donation is in transit',
        delivered: 'Your donation has been delivered',
      };
      const messages = {
        pending: `Delivery of ${donation.code} to ${delivery.ngo?.orgName || 'the NGO'} was reset to pending by our team. Note: ${note}`,
        in_transit: `Donation ${donation.code} is on its way to ${delivery.ngo?.orgName || 'the NGO'} (updated by the WearAgain team). Note: ${note}`,
        delivered: `Donation ${donation.code} has been marked delivered to ${delivery.ngo?.orgName || 'the NGO'} by our team. Note: ${note}`,
      };
      await notifyDonorStatus(donation, {
        type: NOTIFICATION_TYPES.DELIVERY_UPDATE,
        title: titles[target],
        message: messages[target],
        link: '/donor/tracking',
        email: target !== 'pending',
      });
    }
  }

  await logAdminAction(req, {
    action: `delivery.${target}`,
    entityType: 'Delivery',
    entityId: delivery._id,
    description: `Delivery for ${delivery.donation?.code || 'donation'} moved from ${previous} to ${target}. Note: ${note}`,
    metadata: { from: previous, to: target, note, donationCode: delivery.donation?.code || null },
  });

  return ok(res, { delivery: serializeDelivery(delivery) }, { message: `Delivery marked as ${target.replace('_', ' ')}.` });
});
