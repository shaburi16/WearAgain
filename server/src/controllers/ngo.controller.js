import { Ngo } from '../models/Ngo.js';
import { NgoRequirement } from '../models/NgoRequirement.js';
import { NgoDocument } from '../models/NgoDocument.js';
import { Donation } from '../models/Donation.js';
import { ClothingItem } from '../models/ClothingItem.js';
import { DonationMatch } from '../models/DonationMatch.js';
import { Pickup } from '../models/Pickup.js';
import { Delivery } from '../models/Delivery.js';
import { DistributionRecord } from '../models/DistributionRecord.js';
import { User } from '../models/User.js';
import {
  DONATION_STATUS,
  DONATION_STATUS_LABELS,
  NGO_STATUS,
  NOTIFICATION_TYPES,
  DOC_TYPES,
  findCity,
} from '../config/constants.js';
import { asyncHandler, ok, created, buildMeta, parsePagination, escapeRegex } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';
import { tryParseJson } from '../utils/zod.js';
import { toCalendarDate, calendarDaysFromToday, lastNMonths, round1 } from '../utils/helpers.js';
import {
  serializeNgoSelf,
  serializeRequirement,
  serializeDonation,
  serializePickup,
  serializeDelivery,
  serializeDistribution,
  serializeMatch,
  serializeUserBrief,
  serializeDocument,
} from '../utils/serializers.js';
import { DONATION_POPULATE_WITH_DONOR, getDonationExtras } from '../services/donationExtras.service.js';
import { handleNgoRejection, expireOtherMatches } from '../services/matching/engine.js';
import { pushStatus, notifyDonorStatus, fulfillNgoRequirements } from '../services/donation.service.js';
import { notifyAdmins, notifyNgoOwner } from '../services/notification.service.js';
import { getActiveCategoryNames, assertActiveCategory } from '../services/settings.service.js';
import { storePrivateDocument } from '../services/storage.service.js';

const NGO_DONOR_POPULATE = [
  { path: 'items' },
  { path: 'ngo', select: 'orgName slug location address phone email status' },
  { path: 'activeMatch', populate: { path: 'ngo', select: 'orgName slug location' } },
  { path: 'donor', select: 'name email phone createdAt' },
];

function dateLabel(value) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

export const getOverview = asyncHandler(async (req, res) => {
  const ngo = req.ngo;
  const ngoId = ngo._id;

  const [incomingCount, acceptedCount, completedCount, receivedAgg, statusRows, upcomingPickups, recentDonations, requirements, distributionAgg] =
    await Promise.all([
      Donation.countDocuments({ ngo: ngoId, status: DONATION_STATUS.MATCHED }),
      Donation.countDocuments({
        ngo: ngoId,
        status: { $in: [DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED] },
      }),
      Donation.countDocuments({ ngo: ngoId, status: DONATION_STATUS.COMPLETED }),
      Donation.aggregate([
        { $match: { ngo: ngoId, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
        { $group: { _id: null, items: { $sum: '$totalQuantity' }, donations: { $sum: 1 } } },
      ]),
      Donation.aggregate([{ $match: { ngo: ngoId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Pickup.find({ ngo: ngoId, status: { $in: ['scheduled', 'rescheduled'] }, scheduledDate: { $gte: new Date(startOfToday().getTime() - 24 * 3600 * 1000) } })
        .sort({ scheduledDate: 1 })
        .limit(4)
        .populate({ path: 'donation', select: 'code totalQuantity status preferredPickupSlot' })
        .populate({ path: 'donor', select: 'name phone' }),
      Donation.find({ ngo: ngoId }).sort({ updatedAt: -1 }).limit(6).populate(NGO_DONOR_POPULATE),
      NgoRequirement.find({ ngo: ngoId }).sort({ status: 1, urgency: -1, createdAt: -1 }).limit(6),
      DistributionRecord.aggregate([{ $match: { ngo: ngoId } }, { $group: { _id: null, people: { $sum: '$beneficiaryCount' }, items: { $sum: '$totalQuantity' }, records: { $sum: 1 } } }]),
    ]);

  const statusCounts = {};
  for (const row of statusRows) statusCounts[row._id] = row.count;

  const recentActivity = [];
  for (const d of recentDonations) {
    const history = d.statusHistory || [];
    const last = history[history.length - 1];
    if (last) {
      recentActivity.push({
        donationId: String(d._id),
        code: d.code,
        status: last.status,
        statusLabel: DONATION_STATUS_LABELS[last.status] || last.status,
        at: last.at,
        note: last.note || '',
      });
    }
  }
  recentActivity.sort((a, b) => new Date(b.at) - new Date(a.at));

  return ok(res, {
    ngo: serializeNgoSelf(ngo),
    metrics: {
      totalReceived: receivedAgg[0]?.donations || 0,
      itemsReceived: receivedAgg[0]?.items || 0,
      pendingRequests: incomingCount,
      accepted: acceptedCount,
      completed: completedCount,
      upcomingPickups: upcomingPickups.length,
      totalDistributed: distributionAgg[0]?.items || 0,
      peopleReached: distributionAgg[0]?.people || 0,
      distributionRecords: distributionAgg[0]?.records || 0,
      statusCounts,
    },
    upcomingPickups: upcomingPickups.map((p) => ({
      id: String(p._id),
      scheduledDate: p.scheduledDate,
      slot: p.slot,
      status: p.status,
      address: p.addressSnapshot,
      donation: p.donation ? { id: String(p.donation._id), code: p.donation.code, totalQuantity: p.donation.totalQuantity, status: p.donation.status } : null,
      donor: p.donor ? { name: p.donor.name, phone: p.donor.phone } : null,
    })),
    requirements: requirements.map(serializeRequirement),
    recentDonations: recentDonations.slice(0, 5).map((d) => serializeDonation(d)),
    recentActivity: recentActivity.slice(0, 8),
  });
});

/* ------------------------------------------------------------------ */
/* Donations                                                           */
/* ------------------------------------------------------------------ */

const SCOPE_STATUSES = {
  matched: [DONATION_STATUS.MATCHED, DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED],
  accepted: [DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED],
};

export const listNgoDonations = asyncHandler(async (req, res) => {
  const ngoId = req.ngo._id;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 8, maxLimit: 50 });
  const { scope, status, search } = req.query;

  let filter = {};
  if (scope === 'incoming') {
    filter = { ngo: ngoId, status: DONATION_STATUS.MATCHED };
  } else if (scope === 'matched' || scope === 'accepted') {
    filter = { ngo: ngoId, status: { $in: SCOPE_STATUSES[scope] } };
  } else if (scope === 'history') {
    const declinedIds = await DonationMatch.distinct('donation', { ngo: ngoId, status: 'rejected' });
    filter = { $or: [{ ngo: ngoId, status: DONATION_STATUS.COMPLETED }, { _id: { $in: declinedIds } }] };
  } else {
    const matchedIds = await DonationMatch.distinct('donation', { ngo: ngoId });
    filter = { $or: [{ ngo: ngoId }, { _id: { $in: matchedIds } }] };
  }

  if (status && DONATION_STATUS_LABELS[status] && ['matched', 'accepted', 'history', 'all'].includes(scope)) {
    filter = { ...filter, status };
    if (scope === 'history') delete filter.$or;
  }

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const donorIds = await User.find({ role: 'donor', name: rx }).distinct('_id');
    const conds = [{ code: rx }, { donor: { $in: donorIds } }];
    filter = filter.$or ? { $and: [filter, { $or: conds }] } : { ...filter, $or: conds };
  }

  const sortSpec =
    scope === 'incoming' || scope === 'matched' || scope === 'accepted' ? { updatedAt: -1 } : { updatedAt: -1 };

  const [donations, total] = await Promise.all([
    Donation.find(filter).sort(sortSpec).skip(skip).limit(limit).populate(NGO_DONOR_POPULATE),
    Donation.countDocuments(filter),
  ]);

  // Enrich history entries with the decline reason when the NGO rejected the donation earlier.
  const ids = donations.map((d) => d._id);
  const declined = await DonationMatch.find({ donation: { $in: ids }, ngo: ngoId, status: { $in: ['rejected', 'withdrawn', 'expired'] } }).sort({ createdAt: -1 });
  const declineByDonation = new Map();
  for (const m of declined) {
    if (m.status === 'rejected' && !declineByDonation.has(String(m.donation))) {
      declineByDonation.set(String(m.donation), { reason: m.rejectionReason, at: m.rejectedAt, score: m.score });
    }
  }

  const serialized = donations.map((d) => {
    const out = serializeDonation(d);
    const decline = declineByDonation.get(String(d._id));
    if (decline && !d.ngo) out.declineInfo = decline;
    return out;
  });

  return ok(res, { donations: serialized }, { meta: buildMeta(total, page, limit) });
});

async function findNgoDonation(ngoId, donationId) {
  const donation = await Donation.findById(donationId).populate(NGO_DONOR_POPULATE);
  if (!donation) throw ApiError.notFound('Donation not found.');
  const assigned = donation.ngo && String(donation.ngo._id) === String(ngoId);
  if (!assigned) {
    const matched = await DonationMatch.exists({ donation: donation._id, ngo: ngoId });
    if (!matched) throw ApiError.notFound('Donation not found.');
  }
  return donation;
}

export const getNgoDonation = asyncHandler(async (req, res) => {
  const donation = await findNgoDonation(req.ngo._id, req.params.id);
  const extras = await getDonationExtras(donation, { includeMatches: true, includeDistribution: true });
  return ok(res, { donation: serializeDonation(donation, { detail: true }), ...extras });
});

export const acceptDonation = asyncHandler(async (req, res) => {
  const ngo = req.ngo;
  const donation = await Donation.findOne({ _id: req.params.id, ngo: ngo._id }).populate('activeMatch').populate('donor').populate('items');
  if (!donation) throw ApiError.notFound('This donation is not currently assigned to your organisation.');

  const match = donation.activeMatch;
  if (!match) throw ApiError.conflict('There is no active match for this donation.', 'NO_ACTIVE_MATCH');
  if (!['awaiting_acceptance', 'info_requested'].includes(match.status)) {
    throw ApiError.conflict('This donation has already been actioned.', 'ALREADY_ACTIONED');
  }

  const { pickupDate, slot, note } = req.body;
  const lead = calendarDaysFromToday(pickupDate);
  if (lead < 0) throw ApiError.validation([{ field: 'pickupDate', message: 'The pickup date cannot be in the past.' }]);
  if (lead > 45) throw ApiError.validation([{ field: 'pickupDate', message: 'Choose a pickup date within the next 45 days.' }]);

  const now = new Date();
  match.status = 'accepted';
  match.acceptedAt = now;
  await match.save();
  await expireOtherMatches(donation._id, match._id);

  const address = typeof donation.pickupAddress.toObject === 'function' ? donation.pickupAddress.toObject() : donation.pickupAddress;
  const donor = donation.donor;
  const pickup = await Pickup.create({
    donation: donation._id,
    ngo: ngo._id,
    donor: donor._id,
    scheduledDate: toCalendarDate(pickupDate),
    slot,
    addressSnapshot: {
      label: address.label || 'Home',
      line1: address.line1,
      line2: address.line2 || '',
      city: address.city,
      state: address.state || '',
      pincode: address.pincode || '',
    },
    contactName: donor.name,
    contactPhone: donor.phone || '',
    instructions: donation.instructions || '',
    status: 'scheduled',
    history: [{ status: 'scheduled', at: now, by: req.user._id, byRole: 'ngo', note: note || 'Donation accepted and pickup scheduled by the NGO.' }],
  });

  pushStatus(donation, DONATION_STATUS.PICKUP_SCHEDULED, {
    by: req.user._id,
    byRole: 'ngo',
    note: `${ngo.orgName} accepted the donation and scheduled pickup for ${dateLabel(pickupDate)} (${slot}).`,
  });
  await donation.save();

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.PICKUP_CONFIRMED,
    title: `Pickup confirmed by ${ngo.orgName}`,
    message: `Your donation ${donation.code} has been accepted. Pickup is scheduled for ${dateLabel(pickupDate)}, ${slot}. Please keep the items packed and ready${note ? `. Note from the NGO: “${note}”` : ''}.`,
    link: `/donor/tracking`,
  });

  const fresh = await findNgoDonation(ngo._id, donation._id);
  const extras = await getDonationExtras(fresh, { includeMatches: true });
  return ok(res, { donation: serializeDonation(fresh, { detail: true }), pickup: serializePickup(pickup), ...extras }, { message: `Donation accepted. Pickup scheduled for ${dateLabel(pickupDate)}.` });
});

export const rejectDonation = asyncHandler(async (req, res) => {
  const ngo = req.ngo;
  const donation = await Donation.findOne({ _id: req.params.id, ngo: ngo._id }).populate('activeMatch').populate('items').populate('donor');
  if (!donation) throw ApiError.notFound('This donation is not currently assigned to your organisation.');
  const match = donation.activeMatch;
  if (!match || !['awaiting_acceptance', 'info_requested'].includes(match.status)) {
    throw ApiError.conflict('This donation has already been actioned.', 'ALREADY_ACTIONED');
  }

  const outcome = await handleNgoRejection({ donation, match, reason: req.body.reason, actorUser: req.user });
  return ok(
    res,
    { rejected: true, reassigned: Boolean(outcome.reassigned) },
    {
      message: outcome.reassigned
        ? 'Donation declined. It has been passed to the next best-matched NGO.'
        : 'Donation declined. Our team will review it and find another suitable NGO.',
    },
  );
});

export const requestInfo = asyncHandler(async (req, res) => {
  const ngo = req.ngo;
  const donation = await Donation.findOne({ _id: req.params.id, ngo: ngo._id }).populate('activeMatch').populate('items');
  if (!donation) throw ApiError.notFound('This donation is not currently assigned to your organisation.');
  const match = donation.activeMatch;
  if (!match) throw ApiError.conflict('There is no active match for this donation.', 'NO_ACTIVE_MATCH');
  if (match.status === 'info_requested') throw ApiError.conflict('You already have a pending information request for this donation.', 'INFO_ALREADY_REQUESTED');
  if (match.status !== 'awaiting_acceptance') throw ApiError.conflict('This donation has already been actioned.', 'ALREADY_ACTIONED');

  match.status = 'info_requested';
  match.infoRequest = { message: req.body.message, requestedAt: new Date(), requestedBy: req.user._id, response: '', respondedAt: null };
  await match.save();

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.INFO_REQUESTED,
    title: `${ngo.orgName} asked a question about donation ${donation.code}`,
    message: `“${req.body.message}” — Open your donation to reply. The NGO will confirm pickup after hearing back from you.`,
    link: `/donor/donations/${donation._id}`,
  });

  const populated = await DonationMatch.findById(match._id).populate('ngo', 'orgName slug location');
  return ok(res, { match: serializeMatch(populated) }, { message: 'Your question has been sent to the donor.' });
});

/* ------------------------------------------------------------------ */
/* Clothing requirements                                               */
/* ------------------------------------------------------------------ */

export const listRequirements = asyncHandler(async (req, res) => {
  const requirements = await NgoRequirement.find({ ngo: req.ngo._id }).sort({ status: 1, urgency: -1, createdAt: -1 });
  return ok(res, { requirements: requirements.map(serializeRequirement) });
});

export const createRequirement = asyncHandler(async (req, res) => {
  await assertActiveCategory(req.body.category);
  const reqDoc = await NgoRequirement.create({
    ngo: req.ngo._id,
    category: req.body.category,
    itemType: req.body.itemType || '',
    sizes: req.body.sizes || [],
    quantityNeeded: req.body.quantityNeeded,
    urgency: req.body.urgency || 'medium',
    description: req.body.description || '',
    status: 'active',
    createdBy: req.user._id,
  });
  return created(res, { requirement: serializeRequirement(reqDoc) }, { message: 'Clothing requirement published. Matching now includes it.' });
});

export const updateRequirement = asyncHandler(async (req, res) => {
  const requirement = await NgoRequirement.findOne({ _id: req.params.id, ngo: req.ngo._id });
  if (!requirement) throw ApiError.notFound('Requirement not found.');
  const body = req.body;
  if (body.category !== undefined) {
    await assertActiveCategory(body.category);
    requirement.category = body.category;
  }
  if (body.itemType !== undefined) requirement.itemType = body.itemType;
  if (body.sizes !== undefined) requirement.sizes = body.sizes;
  if (body.urgency !== undefined) requirement.urgency = body.urgency;
  if (body.description !== undefined) requirement.description = body.description;
  if (body.quantityNeeded !== undefined) {
    if (body.quantityNeeded < requirement.quantityFulfilled) {
      throw ApiError.validation([
        { field: 'quantityNeeded', message: `Quantity needed cannot be less than the ${requirement.quantityFulfilled} pieces already fulfilled.` },
      ]);
    }
    requirement.quantityNeeded = body.quantityNeeded;
  }
  if (body.status !== undefined) {
    requirement.status = body.status === 'paused' ? 'paused' : requirement.quantityFulfilled >= requirement.quantityNeeded ? 'fulfilled' : 'active';
  } else if (requirement.status === 'fulfilled' && requirement.quantityNeeded > requirement.quantityFulfilled) {
    requirement.status = 'active';
  }
  await requirement.save();
  return ok(res, { requirement: serializeRequirement(requirement) }, { message: 'Requirement updated.' });
});

export const deleteRequirement = asyncHandler(async (req, res) => {
  const requirement = await NgoRequirement.findOneAndDelete({ _id: req.params.id, ngo: req.ngo._id });
  if (!requirement) throw ApiError.notFound('Requirement not found.');
  return ok(res, null, { message: 'Requirement removed. It will no longer influence matching.' });
});

/* ------------------------------------------------------------------ */
/* Pickups & deliveries                                                */
/* ------------------------------------------------------------------ */

function pickupWithRelations(pickup, deliveryMap, donationMap, donorMap) {
  const donation = donationMap.get(String(pickup.donation));
  const donor = donorMap.get(String(pickup.donor));
  return {
    ...serializePickup(pickup),
    donation: donation
      ? { id: String(donation._id), code: donation.code, status: donation.status, statusLabel: DONATION_STATUS_LABELS[donation.status] || donation.status, totalQuantity: donation.totalQuantity, itemCount: donation.itemCount }
      : null,
    donor: donor ? serializeUserBrief(donor) : null,
    delivery: deliveryMap.get(String(pickup._id)) || null,
  };
}

export const listPickups = asyncHandler(async (req, res) => {
  const ngoId = req.ngo._id;
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 50 });
  const { state, search } = req.query;

  const filter = { ngo: ngoId };
  if (state === 'upcoming') {
    filter.status = { $in: ['scheduled', 'rescheduled'] };
    filter.scheduledDate = { $gte: new Date(startOfToday().getTime() - 24 * 3600 * 1000) };
  } else if (state === 'completed') {
    filter.status = { $in: ['completed', 'missed', 'cancelled'] };
  }

  const [pickups, total] = await Promise.all([
    Pickup.find(filter).sort(state === 'upcoming' ? { scheduledDate: 1 } : { scheduledDate: -1 }).skip(skip).limit(limit),
    Pickup.countDocuments(filter),
  ]);

  const donationIds = pickups.map((p) => p.donation);
  const pickupIds = pickups.map((p) => p._id);
  const [deliveries, donations, donors] = await Promise.all([
    Delivery.find({ pickup: { $in: pickupIds } }),
    Donation.find({ _id: { $in: donationIds } }).select('code status totalQuantity itemCount donor'),
    User.find({ _id: { $in: pickups.map((p) => p.donor) } }).select('name email phone createdAt'),
  ]);
  const deliveryMap = new Map(deliveries.map((d) => [String(d.pickup), serializeDelivery(d)]));
  const donationMap = new Map(donations.map((d) => [String(d._id), d]));
  const donorMap = new Map(donors.map((u) => [String(u._id), u]));

  let items = pickups.map((p) => pickupWithRelations(p, deliveryMap, donationMap, donorMap));
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    items = items.filter(
      (p) => rx.test(p.donation?.code || '') || rx.test(p.donor?.name || '') || rx.test(p.address?.city || ''),
    );
  }

  return ok(res, { pickups: items }, { meta: buildMeta(total, page, limit) });
});

export const reschedulePickup = asyncHandler(async (req, res) => {
  const pickup = await Pickup.findOne({ _id: req.params.id, ngo: req.ngo._id }).populate('donation').populate('donor');
  if (!pickup) throw ApiError.notFound('Pickup not found.');
  if (!['scheduled', 'rescheduled'].includes(pickup.status)) throw ApiError.conflict('Only upcoming pickups can be rescheduled.', 'PICKUP_CLOSED');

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
    byRole: 'ngo',
    note: `Moved from ${previous} to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}.${req.body.note ? ` ${req.body.note}` : ''}`,
  });
  await pickup.save();

  if (pickup.donation) {
    pushStatus(pickup.donation, DONATION_STATUS.PICKUP_SCHEDULED, {
      by: req.user._id,
      byRole: 'ngo',
      note: `${req.ngo.orgName} rescheduled pickup to ${dateLabel(req.body.scheduledDate)} (${req.body.slot}).${req.body.note ? ` Note: ${req.body.note}` : ''}`,
    });
    await pickup.donation.save();

    await notifyDonorStatus(pickup.donation, {
      type: NOTIFICATION_TYPES.PICKUP_RESCHEDULED,
      title: `Pickup rescheduled by ${req.ngo.orgName}`,
      message: `Donation ${pickup.donation.code}: pickup moved from ${previous} to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}.${req.body.note ? ` Note from the NGO: “${req.body.note}”` : ''}`,
      link: '/donor/tracking',
    });
  }

  const delivery = await Delivery.findOne({ pickup: pickup._id });
  return ok(
    res,
    {
      pickup: serializePickup(pickup),
      delivery: serializeDelivery(delivery),
      donation: pickup.donation ? { id: String(pickup.donation._id), code: pickup.donation.code, status: pickup.donation.status } : null,
      donor: pickup.donor ? { name: pickup.donor.name, phone: pickup.donor.phone } : null,
    },
    { message: `Pickup rescheduled to ${dateLabel(req.body.scheduledDate)}, ${req.body.slot}. The donor has been notified.` },
  );
});

export const completePickup = asyncHandler(async (req, res) => {
  const pickup = await Pickup.findOne({ _id: req.params.id, ngo: req.ngo._id }).populate('donation');
  if (!pickup) throw ApiError.notFound('Pickup not found.');
  if (!['scheduled', 'rescheduled'].includes(pickup.status)) throw ApiError.conflict('This pickup has already been completed or closed.', 'PICKUP_CLOSED');
  const donation = pickup.donation;
  if (!donation) throw ApiError.notFound('The linked donation was not found.');

  const now = new Date();
  pickup.status = 'completed';
  pickup.completedAt = now;
  pickup.completedBy = req.user._id;
  pickup.collectedQuantity = req.body.collectedQuantity ?? donation.totalQuantity;
  pickup.notes = req.body.notes || '';
  pickup.history.push({ status: 'completed', at: now, by: req.user._id, byRole: 'ngo', note: req.body.notes || 'Items collected from the donor.' });
  await pickup.save();

  pushStatus(donation, DONATION_STATUS.PICKED_UP, {
    by: req.user._id,
    byRole: 'ngo',
    note: `${req.ngo.orgName} collected ${pickup.collectedQuantity} item${pickup.collectedQuantity === 1 ? '' : 's'} from the donor.${req.body.notes ? ` ${req.body.notes}` : ''}`,
  });
  await donation.save();

  const delivery = await Delivery.create({
    donation: donation._id,
    pickup: pickup._id,
    ngo: req.ngo._id,
    status: 'pending',
    history: [{ status: 'pending', at: now, by: req.user._id, byRole: 'ngo', note: 'Collected from donor — awaiting dispatch to the NGO.' }],
  });

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.PICKUP_UPDATED,
    title: 'Your clothes have been picked up',
    message: `${req.ngo.orgName} collected your donation ${donation.code}. It will be marked in transit when dispatched to their centre, then delivered and completed.`,
    link: '/donor/tracking',
  });

  return ok(
    res,
    { pickup: serializePickup(pickup), delivery: serializeDelivery(delivery), donation: { id: String(donation._id), code: donation.code, status: donation.status } },
    { message: 'Pickup recorded as completed. You can now mark the delivery in transit.' },
  );
});

export const dispatchDelivery = asyncHandler(async (req, res) => {
  const delivery = await Delivery.findOne({ _id: req.params.id, ngo: req.ngo._id }).populate('donation');
  if (!delivery) throw ApiError.notFound('Delivery record not found.');
  if (delivery.status !== 'pending') throw ApiError.conflict('Only a pending delivery can be dispatched.', 'INVALID_DELIVERY_STATE');
  const now = new Date();
  delivery.status = 'in_transit';
  delivery.dispatchedAt = now;
  delivery.history.push({ status: 'in_transit', at: now, by: req.user._id, byRole: 'ngo', note: 'Items dispatched towards the NGO centre.' });
  await delivery.save();

  if (delivery.donation) {
    pushStatus(delivery.donation, DONATION_STATUS.IN_TRANSIT, { by: req.user._id, byRole: 'ngo', note: `Items are in transit to ${req.ngo.orgName}.` });
    await delivery.donation.save();
    await notifyDonorStatus(delivery.donation, {
      type: NOTIFICATION_TYPES.DELIVERY_UPDATE,
      title: 'Your donation is in transit',
      message: `Donation ${delivery.donation.code} is on its way to ${req.ngo.orgName}. We'll let you know as soon as it is delivered.`,
      link: '/donor/tracking',
    });
  }
  return ok(res, { delivery: serializeDelivery(delivery) }, { message: 'Delivery marked as in transit. The donor has been notified.' });
});

export const deliverDelivery = asyncHandler(async (req, res) => {
  const delivery = await Delivery.findOne({ _id: req.params.id, ngo: req.ngo._id }).populate('donation');
  if (!delivery) throw ApiError.notFound('Delivery record not found.');
  if (!['pending', 'in_transit', 'issue'].includes(delivery.status)) throw ApiError.conflict('This delivery has already been completed.', 'INVALID_DELIVERY_STATE');
  const donation = delivery.donation;
  const now = new Date();
  delivery.status = 'delivered';
  delivery.deliveredAt = now;
  delivery.receivedBy = req.body.receivedBy || '';
  delivery.receivedQuantity = req.body.receivedQuantity ?? donation?.totalQuantity;
  delivery.notes = req.body.notes || '';
  delivery.issue = '';
  delivery.history.push({ status: 'delivered', at: now, by: req.user._id, byRole: 'ngo', note: req.body.notes || 'Delivered and received at the NGO centre.' });
  await delivery.save();

  if (donation) {
    pushStatus(donation, DONATION_STATUS.DELIVERED, {
      by: req.user._id,
      byRole: 'ngo',
      note: `Delivered to ${req.ngo.orgName} and received${delivery.receivedBy ? ` by ${delivery.receivedBy}` : ''}.`,
    });
    await donation.save();
    await notifyDonorStatus(donation, {
      type: NOTIFICATION_TYPES.DELIVERY_UPDATE,
      title: 'Your donation has been delivered',
      message: `Donation ${donation.code} has reached ${req.ngo.orgName}. They will now confirm the final receipt and complete your donation.`,
      link: '/donor/tracking',
    });
  }
  return ok(res, { delivery: serializeDelivery(delivery) }, { message: 'Delivery recorded. You can now complete the donation.' });
});

export const completeDonation = asyncHandler(async (req, res) => {
  const ngo = req.ngo;
  const donation = await Donation.findOne({ _id: req.params.id, ngo: ngo._id }).populate('items');
  if (!donation) throw ApiError.notFound('Donation not found.');
  if (donation.status !== DONATION_STATUS.DELIVERED) {
    throw ApiError.conflict('A donation can be completed only after it has been marked as delivered.', 'INVALID_STATE');
  }

  pushStatus(donation, DONATION_STATUS.COMPLETED, {
    by: req.user._id,
    byRole: 'ngo',
    note: `${ngo.orgName} confirmed receipt and completed the donation.${req.body?.note ? ` ${req.body.note}` : ''}`,
  });
  await donation.save();
  await fulfillNgoRequirements(donation, donation.items);

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.DONATION_COMPLETED,
    title: `Donation ${donation.code} is complete — thank you!`,
    message: `Your ${donation.totalQuantity} item${donation.totalQuantity === 1 ? '' : 's'} have been received by ${ngo.orgName} and will be recorded in their distribution log. You can view your updated impact in the dashboard.`,
    link: `/donor/donations/${donation._id}`,
  });

  return ok(
    res,
    { donation: { id: String(donation._id), code: donation.code, status: donation.status, statusLabel: DONATION_STATUS_LABELS[donation.status], completedAt: donation.completedAt } },
    { message: 'Donation completed. Thank you for closing the loop!' },
  );
});

/* ------------------------------------------------------------------ */
/* Distribution records                                                */
/* ------------------------------------------------------------------ */

export const listDistributions = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 50 });
  const [records, total, totals] = await Promise.all([
    DistributionRecord.find({ ngo: req.ngo._id })
      .sort({ distributionDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('donation', 'code'),
    DistributionRecord.countDocuments({ ngo: req.ngo._id }),
    DistributionRecord.aggregate([
      { $match: { ngo: req.ngo._id } },
      { $group: { _id: null, items: { $sum: '$totalQuantity' }, people: { $sum: '$beneficiaryCount' }, records: { $sum: 1 } } },
    ]),
  ]);

  return ok(
    res,
    {
      records: records.map((r) => ({ ...serializeDistribution(r), donationCode: r.donation?.code || null })),
      totals: { items: totals[0]?.items || 0, people: totals[0]?.people || 0, records: totals[0]?.records || 0 },
    },
    { meta: buildMeta(total, page, limit) },
  );
});

export const createDistribution = asyncHandler(async (req, res) => {
  const body = req.body;
  const activeCategories = await getActiveCategoryNames();
  const invalid = body.items.find((i) => !activeCategories.includes(i.category));
  if (invalid) throw ApiError.validation([{ field: 'items', message: `"${invalid.category}" is not a valid clothing category.` }]);

  if (body.donationId) {
    const donation = await Donation.findOne({ _id: body.donationId, ngo: req.ngo._id });
    if (!donation) throw ApiError.validation([{ field: 'donationId', message: 'Select a donation that was completed by your organisation.' }]);
  }

  const totalQuantity = body.items.reduce((sum, i) => sum + i.quantity, 0);
  const record = await DistributionRecord.create({
    ngo: req.ngo._id,
    donation: body.donationId || null,
    items: body.items,
    totalQuantity,
    distributionDate: toCalendarDate(body.distributionDate),
    beneficiaryGroup: body.beneficiaryGroup,
    beneficiaryCount: body.beneficiaryCount || 0,
    location: body.location,
    notes: body.notes || '',
    recordedBy: req.user._id,
  });
  return created(res, { record: serializeDistribution(record) }, { message: `Distribution record saved — ${totalQuantity} items recorded.` });
});

export const updateDistribution = asyncHandler(async (req, res) => {
  const record = await DistributionRecord.findOne({ _id: req.params.id, ngo: req.ngo._id });
  if (!record) throw ApiError.notFound('Distribution record not found.');
  const body = req.body;
  const totalQuantity = body.items.reduce((sum, i) => sum + i.quantity, 0);
  record.items = body.items;
  record.totalQuantity = totalQuantity;
  record.distributionDate = toCalendarDate(body.distributionDate);
  record.beneficiaryGroup = body.beneficiaryGroup;
  record.beneficiaryCount = body.beneficiaryCount || 0;
  record.location = body.location;
  record.notes = body.notes || '';
  if (body.donationId !== undefined) {
    if (body.donationId) {
      const donation = await Donation.findOne({ _id: body.donationId, ngo: req.ngo._id });
      if (!donation) throw ApiError.validation([{ field: 'donationId', message: 'Select a donation completed by your organisation.' }]);
    }
    record.donation = body.donationId || null;
  }
  await record.save();
  return ok(res, { record: serializeDistribution(record) }, { message: 'Distribution record updated.' });
});

export const deleteDistribution = asyncHandler(async (req, res) => {
  const record = await DistributionRecord.findOneAndDelete({ _id: req.params.id, ngo: req.ngo._id });
  if (!record) throw ApiError.notFound('Distribution record not found.');
  return ok(res, null, { message: 'Distribution record deleted.' });
});

/* ------------------------------------------------------------------ */
/* Analytics & impact                                                  */
/* ------------------------------------------------------------------ */

export const getAnalytics = asyncHandler(async (req, res) => {
  const ngoId = req.ngo._id;
  const months = lastNMonths(6);

  const [monthlyRows, categoryRows, distributionAgg, statusRows, recentCompleted, receivedAgg] = await Promise.all([
    Donation.aggregate([
      { $match: { ngo: ngoId, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: { $ifNull: ['$completedAt', { $ifNull: ['$deliveredAt', '$createdAt'] }] } } },
          donations: { $sum: 1 },
          quantity: { $sum: '$totalQuantity' },
        },
      },
    ]),
    Donation.aggregate([
      { $match: { ngo: ngoId, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $lookup: { from: 'clothingitems', localField: 'items', foreignField: '_id', as: 'itemDocs' } },
      { $unwind: '$itemDocs' },
      { $group: { _id: '$itemDocs.category', quantity: { $sum: '$itemDocs.quantity' } } },
      { $sort: { quantity: -1 } },
    ]),
    DistributionRecord.aggregate([
      { $match: { ngo: ngoId } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$distributionDate' } },
          items: { $sum: '$totalQuantity' },
          people: { $sum: '$beneficiaryCount' },
          records: { $sum: 1 },
        },
      },
    ]),
    Donation.aggregate([{ $match: { ngo: ngoId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Donation.find({ ngo: ngoId, status: DONATION_STATUS.COMPLETED }).sort({ completedAt: -1 }).limit(5).populate('items', 'category type quantity').select('code totalQuantity completedAt items'),
    Donation.aggregate([
      { $match: { ngo: ngoId, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: null, quantity: { $sum: '$totalQuantity' }, donations: { $sum: 1 } } },
    ]),
  ]);

  const monthlyMap = new Map(monthlyRows.map((r) => [r._id, r]));
  const distMap = new Map(distributionAgg.map((r) => [r._id, r]));
  const monthlyDonations = months.map((m) => ({
    key: m.key,
    label: m.label,
    fullLabel: m.fullLabel,
    donations: monthlyMap.get(m.key)?.donations || 0,
    quantity: monthlyMap.get(m.key)?.quantity || 0,
    distributed: distMap.get(m.key)?.items || 0,
    peopleReached: distMap.get(m.key)?.people || 0,
  }));

  const totalCategoryQty = categoryRows.reduce((s, r) => s + r.quantity, 0) || 1;
  const categoryDistribution = categoryRows.map((r) => ({
    category: r._id,
    quantity: r.quantity,
    percent: Math.round((r.quantity / totalCategoryQty) * 1000) / 10,
  }));

  const statusCounts = {};
  for (const row of statusRows) statusCounts[row._id] = row.count;

  const totalDistributed = distributionAgg.reduce((s, r) => s + r.items, 0);
  const totalPeople = distributionAgg.reduce((s, r) => s + r.people, 0);
  const totalRecords = distributionAgg.reduce((s, r) => s + r.records, 0);
  const receivedQty = receivedAgg[0]?.quantity || 0;

  return ok(res, {
    monthlyDonations,
    categoryDistribution,
    statusCounts,
    recentCompleted: recentCompleted.map((d) => ({
      id: String(d._id),
      code: d.code,
      totalQuantity: d.totalQuantity,
      completedAt: d.completedAt,
      items: (d.items || []).map((i) => ({ category: i.category, type: i.type, quantity: i.quantity })),
    })),
    impact: {
      itemsReceived: receivedQty,
      donationsReceived: receivedAgg[0]?.donations || 0,
      itemsDistributed: totalDistributed,
      peopleReached: totalPeople,
      distributionRecords: totalRecords,
      distributionRate: receivedQty ? round1(Math.min(100, (totalDistributed / receivedQty) * 100)) : 0,
    },
  });
});

/* ------------------------------------------------------------------ */
/* Organisation profile (also available while pending verification)    */
/* ------------------------------------------------------------------ */

async function loadOwnNgo(req) {
  const ngo = await Ngo.findOne({ user: req.user._id }).populate('documents');
  if (!ngo) throw ApiError.notFound('No organisation profile is linked to this account.');
  return ngo;
}

export const getNgoProfile = asyncHandler(async (req, res) => {
  const ngo = await loadOwnNgo(req);
  const [activeLoad, requirementsCount] = await Promise.all([
    Donation.countDocuments({
      ngo: ngo._id,
      status: { $in: [DONATION_STATUS.MATCHED, DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED] },
    }),
    NgoRequirement.countDocuments({ ngo: ngo._id, status: 'active' }),
  ]);
  return ok(res, {
    ngo: serializeNgoSelf(ngo),
    capacity: {
      maxOpenDonations: ngo.capacity?.maxOpenDonations || 8,
      activeLoad,
      capacityLeft: Math.max(0, (ngo.capacity?.maxOpenDonations || 8) - activeLoad),
    },
    requirementsCount,
  });
});

export const updateNgoProfile = asyncHandler(async (req, res) => {
  const ngo = await loadOwnNgo(req);
  const body = req.body;
  const editable = ['orgName', 'regType', 'contactPerson', 'phone', 'website', 'description', 'focusAreas', 'serviceAreas', 'operatingDays', 'acceptingDonations'];
  for (const key of editable) {
    if (body[key] !== undefined) ngo[key] = body[key];
  }
  if (body.website && body.website !== '' && !/^https?:\/\//i.test(body.website)) ngo.website = `https://${body.website}`;
  if (body.foundedYear !== undefined) {
    if (body.foundedYear === '') ngo.foundedYear = undefined;
    else ngo.foundedYear = body.foundedYear;
  }
  if (body.capacity?.maxOpenDonations !== undefined) ngo.capacity.maxOpenDonations = body.capacity.maxOpenDonations;
  if (body.address) {
    ngo.address = { ...ngo.address.toObject(), ...body.address };
    const cityInfo = findCity(body.address.city, body.address.state);
    ngo.location = {
      city: body.address.city,
      state: body.address.state || ngo.address.state || cityInfo?.state || '',
      lat: cityInfo?.lat,
      lng: cityInfo?.lng,
    };
  }
  await ngo.save();
  const populated = await Ngo.findById(ngo._id).populate('documents');
  return ok(res, { ngo: serializeNgoSelf(populated) }, { message: 'Organisation profile updated.' });
});

export const uploadNgoDocuments = asyncHandler(async (req, res) => {
  const ngo = await loadOwnNgo(req);
  const files = Array.isArray(req.files) ? req.files : [];
  if (!files.length) throw ApiError.validation([{ field: 'documents', message: 'Choose at least one document to upload.' }]);

  const docTypes = tryParseJson(req.body.docTypes, []);
  const createdDocs = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    // eslint-disable-next-line no-await-in-loop
    const stored = await storePrivateDocument(file.buffer, { mimeType: file.mimetype, originalName: file.originalname });
    const type = DOC_TYPES.includes(docTypes[i]) ? docTypes[i] : 'other';
    // eslint-disable-next-line no-await-in-loop
    const doc = await NgoDocument.create({
      ngo: ngo._id,
      uploadedBy: req.user._id,
      type,
      title: `${type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} — ${file.originalname}`.slice(0, 120),
      fileName: file.originalname.slice(0, 180),
      mimeType: file.mimetype,
      size: file.size,
      storage: stored.storage,
      filePath: stored.filePath,
      publicId: stored.publicId,
      status: 'pending',
    });
    createdDocs.push(doc);
    ngo.documents.push(doc._id);
  }

  const resubmitting = [NGO_STATUS.REJECTED].includes(ngo.status);
  if (resubmitting) {
    ngo.status = NGO_STATUS.PENDING;
    ngo.statusReason = '';
    ngo.reviewedAt = null;
  }
  await ngo.save();

  if (resubmitting) {
    await notifyAdmins({
      type: NOTIFICATION_TYPES.NGO_VERIFICATION,
      title: 'NGO resubmitted its application',
      message: `${ngo.orgName} uploaded new documents and is awaiting verification again.`,
      link: '/admin/verification',
      meta: { ngoId: String(ngo._id) },
    });
  }
  return created(
    res,
    { documents: createdDocs.map(serializeDocument) },
    { message: resubmitting ? 'Documents uploaded. Your application is back in the verification queue.' : 'Documents uploaded for admin review.' },
  );
});
