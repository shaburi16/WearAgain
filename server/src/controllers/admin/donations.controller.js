import { Donation } from '../../models/Donation.js';
import { ClothingItem } from '../../models/ClothingItem.js';
import { DonationMatch } from '../../models/DonationMatch.js';
import { Ngo } from '../../models/Ngo.js';
import { NgoRequirement } from '../../models/NgoRequirement.js';
import { Pickup } from '../../models/Pickup.js';
import { Delivery } from '../../models/Delivery.js';
import { AiScan } from '../../models/AiScan.js';
import { User } from '../../models/User.js';
import {
  DONATION_STATUS,
  DONATION_STATUS_LABELS,
  NGO_STATUS,
  NGO_LOAD_STATUSES,
  NOTIFICATION_TYPES,
  MATCHING,
} from '../../config/constants.js';
import { asyncHandler, ok, buildMeta, parsePagination, escapeRegex } from '../../utils/response.js';
import { ApiError } from '../../utils/errors.js';
import { dateRange } from '../../utils/helpers.js';
import { serializeDonation, serializeMatch, serializeScan } from '../../utils/serializers.js';
import { DONATION_POPULATE_WITH_DONOR, getDonationExtras } from '../../services/donationExtras.service.js';
import { pushStatus, notifyDonorStatus } from '../../services/donation.service.js';
import { assignDonationToNgo, runMatching, evaluateNgo } from '../../services/matching/engine.js';
import { logAdminAction } from '../../services/audit.service.js';
import { notifyNgoOwner } from '../../services/notification.service.js';

const MATCHED_ONWARD = [
  DONATION_STATUS.MATCHED,
  DONATION_STATUS.PICKUP_SCHEDULED,
  DONATION_STATUS.PICKED_UP,
  DONATION_STATUS.IN_TRANSIT,
  DONATION_STATUS.DELIVERED,
  DONATION_STATUS.COMPLETED,
];

/** Evaluate every verified NGO (including ones at capacity or below threshold) for manual assignment. */
async function buildCandidates(donation, excludeNgoIds = []) {
  const [items, ngos, requirements, loads, rejected] = await Promise.all([
    ClothingItem.find({ donation: donation._id }),
    Ngo.find({ status: NGO_STATUS.VERIFIED, _id: { $nin: excludeNgoIds } }).sort({ orgName: 1 }),
    NgoRequirement.find({ status: 'active' }),
    Donation.aggregate([
      { $match: { status: { $in: NGO_LOAD_STATUSES }, ngo: { $ne: null } } },
      { $group: { _id: '$ngo', count: { $sum: 1 } } },
    ]),
    DonationMatch.find({ donation: donation._id, status: 'rejected' }).select('ngo'),
  ]);
  const reqByNgo = new Map();
  for (const r of requirements) {
    const key = String(r.ngo);
    if (!reqByNgo.has(key)) reqByNgo.set(key, []);
    reqByNgo.get(key).push(r);
  }
  const loadByNgo = new Map(loads.map((l) => [String(l._id), l.count]));
  const rejectedIds = new Set(rejected.map((m) => String(m.ngo)));

  return ngos
    .map((ngo) => {
      const activeLoad = loadByNgo.get(String(ngo._id)) || 0;
      const result = evaluateNgo({
        items,
        pickupAddress: donation.pickupAddress || {},
        ngo,
        requirements: reqByNgo.get(String(ngo._id)) || [],
        activeLoad,
        maxOpen: ngo.capacity?.maxOpenDonations || 8,
      });
      return {
        ngo: {
          id: String(ngo._id),
          orgName: ngo.orgName,
          slug: ngo.slug,
          city: ngo.location?.city || ngo.address?.city || '',
          state: ngo.location?.state || ngo.address?.state || '',
          acceptingDonations: ngo.acceptingDonations,
          capacity: { maxOpenDonations: ngo.capacity?.maxOpenDonations || 8 },
          activeLoad,
          capacityLeft: Math.max(0, (ngo.capacity?.maxOpenDonations || 8) - activeLoad),
          declinedBefore: rejectedIds.has(String(ngo._id)),
        },
        score: result.score,
        band: result.band,
        breakdown: result.breakdown,
        reasons: result.reasons,
        matchedQty: result.matchedQty,
        coveragePct: result.coveragePct,
        distanceKm: result.distanceKm,
      };
    })
    .sort((a, b) => b.score - a.score || a.ngo.orgName.localeCompare(b.ngo.orgName));
}

async function loadAdminDonation(id) {
  const donation = await Donation.findById(id).populate(DONATION_POPULATE_WITH_DONOR);
  if (!donation) throw ApiError.notFound('Donation not found.');
  return donation;
}

/* ------------------------------------------------------------------ */
/* List & detail                                                       */
/* ------------------------------------------------------------------ */

export const listDonations = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 100 });
  const { status, flagged, search, category, city, from, to } = req.query;
  const filter = {};

  if (status) filter.status = status;
  if (flagged === 'true') filter['flagged.isFlagged'] = true;
  if (flagged === 'false') filter['flagged.isFlagged'] = { $ne: true };
  if (city) filter['pickupAddress.city'] = new RegExp(`^${escapeRegex(city)}$`, 'i');
  const range = dateRange(from, to);
  if (range) filter.createdAt = range;

  if (category) {
    const itemDonationIds = await ClothingItem.distinct('donation', { category, donation: { $ne: null } });
    filter._id = { $in: itemDonationIds };
  }

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const [donorIds, ngoIds] = await Promise.all([
      User.find({ $or: [{ name: rx }, { email: rx }] }).distinct('_id'),
      Ngo.find({ orgName: rx }).distinct('_id'),
    ]);
    const conds = [{ code: rx }, { donor: { $in: donorIds } }, { ngo: { $in: ngoIds } }];
    const existing = filter.$or ? { $and: [{ $or: filter.$or }, { $or: conds }] } : { $or: conds };
    delete filter.$or;
    filter.$and = [...(filter.$and || []), existing];
  }

  const [donations, total, counts] = await Promise.all([
    Donation.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).populate(DONATION_POPULATE_WITH_DONOR),
    Donation.countDocuments(filter),
    Donation.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const countsMap = { all: 0 };
  for (const row of counts) {
    countsMap[row._id] = row.count;
    countsMap.all += row.count;
  }

  return ok(res, { donations: donations.map((d) => serializeDonation(d)), counts: countsMap }, { meta: buildMeta(total, page, limit) });
});

export const getDonationDetail = asyncHandler(async (req, res) => {
  const donation = await loadAdminDonation(req.params.id);
  const extras = await getDonationExtras(donation, { includeMatches: true, includeDistribution: true });

  const scanIds = [];
  const imageUrls = [];
  for (const item of donation.items) {
    if (item.aiScan?.scanId) scanIds.push(item.aiScan.scanId);
    for (const img of item.images || []) imageUrls.push(img.url);
  }
  const [scans, candidates] = await Promise.all([
    scanIds.length || imageUrls.length
      ? AiScan.find({ $or: [{ _id: { $in: scanIds } }, { imageUrl: { $in: imageUrls } }] }).sort({ createdAt: -1 }).limit(20)
      : [],
    buildCandidates(donation),
  ]);

  return ok(res, {
    donation: serializeDonation(donation, { detail: true }),
    ...extras,
    aiScans: scans.map(serializeScan),
    candidates,
    matching: { type: 'rule-based', version: MATCHING.version, weights: MATCHING.weights },
  });
});

/* ------------------------------------------------------------------ */
/* Flag / status / cancel / reject                                     */
/* ------------------------------------------------------------------ */

export const flagDonation = asyncHandler(async (req, res) => {
  const donation = await Donation.findById(req.params.id);
  if (!donation) throw ApiError.notFound('Donation not found.');
  const { flagged, reason } = req.body;

  donation.flagged = flagged
    ? { isFlagged: true, reason: reason || 'Flagged for review by an administrator.', flaggedBy: req.user._id, flaggedAt: new Date() }
    : { isFlagged: false, reason: '', flaggedAt: undefined };
  await donation.save();

  await logAdminAction(req, {
    action: flagged ? 'donation.flag' : 'donation.unflag',
    entityType: 'Donation',
    entityId: donation._id,
    description: `${flagged ? 'Flagged' : 'Unflagged'} donation ${donation.code}${reason ? ` — ${reason}` : ''}`,
    metadata: { code: donation.code, reason: reason || '' },
  });

  return ok(res, { flagged: donation.flagged }, { message: flagged ? 'Donation flagged for review.' : 'Flag removed from donation.' });
});

export const updateDonationStatus = asyncHandler(async (req, res) => {
  const { status: target, note } = req.body;
  const donation = await Donation.findById(req.params.id).populate('items').populate('ngo').populate('activeMatch');
  if (!donation) throw ApiError.notFound('Donation not found.');
  const previous = donation.status;
  const now = new Date();

  if ([DONATION_STATUS.COMPLETED, DONATION_STATUS.CANCELLED, DONATION_STATUS.REJECTED, DONATION_STATUS.DRAFT].includes(previous)) {
    throw ApiError.conflict(`A ${DONATION_STATUS_LABELS[previous].toLowerCase()} donation cannot be changed.`, 'INVALID_STATE');
  }
  const acceptedMatch = donation.activeMatch && donation.activeMatch.status === 'accepted';

  if (target === 'under_review') {
    if (acceptedMatch) throw ApiError.conflict('The NGO has already accepted this donation and a pickup is scheduled. Cancel the donation first if it must be reassigned.', 'ALREADY_ACCEPTED');
    if (MATCHED_ONWARD.includes(previous) && donation.activeMatch) {
      await DonationMatch.updateOne({ _id: donation.activeMatch._id }, { $set: { status: 'withdrawn' } });
    }
    await DonationMatch.updateMany({ donation: donation._id, status: { $in: ['recommended', 'awaiting_acceptance', 'info_requested'] } }, { $set: { status: 'expired' } });
    donation.ngo = null;
    donation.activeMatch = null;
    pushStatus(donation, DONATION_STATUS.UNDER_REVIEW, { by: req.user._id, byRole: 'admin', note: note || 'Reopened for manual review by the WearAgain team.' });
    await donation.save();

    await logAdminAction(req, {
      action: 'donation.status.under_review',
      entityType: 'Donation',
      entityId: donation._id,
      description: `Moved donation ${donation.code} from ${DONATION_STATUS_LABELS[previous]} to Under Review.`,
      metadata: { code: donation.code, from: previous, to: target, note: note || '' },
    });
  } else if (target === 'rejected') {
    if (acceptedMatch) throw ApiError.conflict('The NGO has already accepted this donation. Cancel it instead if needed, with a note.', 'ALREADY_ACCEPTED');
    const reason = note || 'Rejected during review by the WearAgain team.';
    await DonationMatch.updateMany({ donation: donation._id, status: { $in: ['recommended', 'awaiting_acceptance', 'info_requested'] } }, { $set: { status: 'expired' } });
    donation.ngo = null;
    donation.activeMatch = null;
    donation.rejectionReason = reason;
    pushStatus(donation, DONATION_STATUS.REJECTED, { by: req.user._id, byRole: 'admin', note: `Rejected by WearAgain team: ${reason}` });
    await donation.save();

    await notifyDonorStatus(donation, {
      type: NOTIFICATION_TYPES.DONATION_REJECTED,
      title: `Donation ${donation.code} could not be accepted`,
      message: `After review, our team could not accept this donation. Reason: “${reason}” You can edit the items and submit a new donation any time — reply to support if you have questions.`,
    });
    await logAdminAction(req, {
      action: 'donation.reject',
      entityType: 'Donation',
      entityId: donation._id,
      description: `Rejected donation ${donation.code} — ${reason}`,
      metadata: { code: donation.code, from: previous, reason },
    });
  } else if (target === 'cancelled') {
    if ([DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED].includes(previous)) {
      throw ApiError.conflict('Items have already been collected for this donation, so it cannot be cancelled.', 'CANNOT_CANCEL');
    }
    const reason = note || 'Cancelled by the WearAgain team.';
    const ngo = donation.ngo;
    if (donation.activeMatch && ['awaiting_acceptance', 'info_requested', 'accepted'].includes(donation.activeMatch.status)) {
      await DonationMatch.updateOne({ _id: donation.activeMatch._id }, { $set: { status: 'withdrawn', overrideNote: reason } });
    }
    await DonationMatch.updateMany({ donation: donation._id, status: { $in: ['recommended', 'awaiting_acceptance', 'info_requested'] } }, { $set: { status: 'expired' } });
    await Pickup.updateMany({ donation: donation._id, status: { $in: ['scheduled', 'rescheduled'] } }, { $set: { status: 'cancelled', notes: `Cancelled by admin: ${reason}` } });
    donation.ngo = null;
    donation.activeMatch = null;
    donation.cancellation = { reason, by: 'admin', at: now };
    pushStatus(donation, DONATION_STATUS.CANCELLED, { by: req.user._id, byRole: 'admin', note: `Cancelled by WearAgain team: ${reason}` });
    await donation.save();

    if (ngo) {
      await notifyNgoOwner(ngo, {
        type: NOTIFICATION_TYPES.DONATION_CANCELLED,
        title: 'Donation cancelled by WearAgain team',
        message: `Donation ${donation.code} was cancelled by an administrator. Reason: ${reason}. No pickup is needed.`,
        link: '/ngo/overview',
        meta: { donationId: String(donation._id) },
      });
    }
    await notifyDonorStatus(donation, {
      type: NOTIFICATION_TYPES.DONATION_CANCELLED,
      title: `Donation ${donation.code} was cancelled`,
      message: `Your donation was cancelled by our team. Reason: “${reason}” You can create a new donation any time or contact support for help.`,
    });
    await logAdminAction(req, {
      action: 'donation.cancel',
      entityType: 'Donation',
      entityId: donation._id,
      description: `Cancelled donation ${donation.code} — ${reason}`,
      metadata: { code: donation.code, from: previous, reason, ngoId: ngo ? String(ngo._id) : null },
    });
  }

  const fresh = await loadAdminDonation(donation._id);
  const extras = await getDonationExtras(fresh, { includeMatches: true, includeDistribution: true });
  return ok(res, { donation: serializeDonation(fresh, { detail: true }), ...extras }, { message: `Donation ${fresh.code} is now ${DONATION_STATUS_LABELS[fresh.status]}.` });
});

/* ------------------------------------------------------------------ */
/* Manual matching / override                                          */
/* ------------------------------------------------------------------ */

export const assignNgo = asyncHandler(async (req, res) => {
  const { ngoId, note } = req.body;
  const donation = await Donation.findById(req.params.id).populate('ngo').populate('activeMatch');
  if (!donation) throw ApiError.notFound('Donation not found.');

  if ([DONATION_STATUS.COMPLETED, DONATION_STATUS.CANCELLED, DONATION_STATUS.REJECTED, DONATION_STATUS.DRAFT].includes(donation.status)) {
    throw ApiError.conflict(`A ${DONATION_STATUS_LABELS[donation.status].toLowerCase()} donation cannot be reassigned.`, 'INVALID_STATE');
  }
  if ([DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED].includes(donation.status)) {
    throw ApiError.conflict('The NGO has already accepted this donation and a pickup is scheduled. Cancel the donation before assigning a different NGO.', 'ALREADY_ACCEPTED');
  }

  const targetNgo = await Ngo.findById(ngoId);
  if (!targetNgo) throw ApiError.notFound('The selected NGO was not found.');
  if (targetNgo.status !== NGO_STATUS.VERIFIED) throw ApiError.conflict('Only verified NGOs can be assigned donations.', 'NGO_NOT_VERIFIED');

  const previousNgo = donation.ngo ? { id: String(donation.ngo._id), orgName: donation.ngo.orgName } : null;
  if (previousNgo && previousNgo.id === String(targetNgo._id) && donation.activeMatch && ['awaiting_acceptance', 'info_requested'].includes(donation.activeMatch.status)) {
    throw ApiError.conflict(`${targetNgo.orgName} is already assigned to this donation.`, 'SAME_NGO');
  }

  // A match doc for this NGO may already exist from earlier recommendations — reuse it so history stays clean.
  const existing = await DonationMatch.findOne({ donation: donation._id, ngo: targetNgo._id, status: { $in: ['recommended', 'awaiting_acceptance', 'info_requested'] } }).sort({ createdAt: -1 });
  const isOverride = Boolean(previousNgo && previousNgo.id !== String(targetNgo._id));
  let rejectedBefore = false;
  if (!existing) {
    rejectedBefore = Boolean(await DonationMatch.exists({ donation: donation._id, ngo: targetNgo._id, status: 'rejected' }));
  }

  const outcome = await assignDonationToNgo({
    donation,
    ngo: targetNgo,
    matchDoc: existing || null,
    assignedBy: 'admin',
    actorUser: req.user,
    note,
    isOverride,
  });

  await logAdminAction(req, {
    action: isOverride ? 'donation.match.override' : 'donation.match.manual',
    entityType: 'Donation',
    entityId: donation._id,
    description: isOverride
      ? `Overrode match for ${donation.code}: ${previousNgo.orgName} → ${targetNgo.orgName}. Note: ${note}`
      : `Manually assigned ${donation.code} to ${targetNgo.orgName}. Note: ${note}`,
    metadata: {
      code: donation.code,
      fromNgo: previousNgo,
      toNgo: { id: String(targetNgo._id), orgName: targetNgo.orgName },
      score: outcome.match.score,
      band: outcome.match.band,
      note,
      previousNgoDeclinedBefore: rejectedBefore,
    },
  });

  const fresh = await loadAdminDonation(donation._id);
  const extras = await getDonationExtras(fresh, { includeMatches: true, includeDistribution: true });
  const candidates = await buildCandidates(fresh);

  return ok(
    res,
    { donation: serializeDonation(fresh, { detail: true }), ...extras, candidates },
    {
      message: isOverride
        ? `Match overridden: ${fresh.code} is now assigned to ${targetNgo.orgName}. The change is in the audit log.`
        : `Donation ${fresh.code} assigned to ${targetNgo.orgName}. They will confirm pickup shortly.`,
    },
  );
});

export const rematchDonation = asyncHandler(async (req, res) => {
  const donation = await Donation.findById(req.params.id).populate('activeMatch').populate('ngo');
  if (!donation) throw ApiError.notFound('Donation not found.');

  if ([DONATION_STATUS.COMPLETED, DONATION_STATUS.CANCELLED, DONATION_STATUS.REJECTED, DONATION_STATUS.DRAFT].includes(donation.status)) {
    throw ApiError.conflict(`A ${DONATION_STATUS_LABELS[donation.status].toLowerCase()} donation cannot be re-matched.`, 'INVALID_STATE');
  }
  if (donation.activeMatch && donation.activeMatch.status === 'accepted') {
    throw ApiError.conflict('The NGO has already accepted this donation. Cancel it first if it must be re-matched.', 'ALREADY_ACCEPTED');
  }
  if (donation.activeMatch && ['awaiting_acceptance', 'info_requested'].includes(donation.activeMatch.status)) {
    await DonationMatch.updateOne({ _id: donation.activeMatch._id }, { $set: { status: 'withdrawn', overrideNote: req.body?.note || 'Withdrawn for re-matching by admin.' } });
  }
  const previousNgo = donation.ngo ? donation.ngo.orgName : null;
  donation.ngo = null;
  donation.activeMatch = null;
  donation.status = DONATION_STATUS.UNDER_REVIEW;
  await donation.save();

  const result = await runMatching(donation, { autoAssign: true });

  await logAdminAction(req, {
    action: 'donation.match.rerun',
    entityType: 'Donation',
    entityId: donation._id,
    description: `Re-ran rule-based matching for ${donation.code}${previousNgo ? ` (previously ${previousNgo})` : ''} → ${result.assigned ? `assigned to ${result.match.snapshot?.ngoName}` : 'no auto-assignment'}.`,
    metadata: { code: donation.code, assigned: result.assigned, score: result.match?.score || null },
  });

  const fresh = await loadAdminDonation(donation._id);
  const extras = await getDonationExtras(fresh, { includeMatches: true, includeDistribution: true });
  const candidates = await buildCandidates(fresh);
  return ok(
    res,
    { assigned: result.assigned, donation: serializeDonation(fresh, { detail: true }), ...extras, candidates },
    {
      message: result.assigned
        ? `Matching re-run: ${fresh.code} was assigned to ${result.match.snapshot?.ngoName} (score ${result.match.score}/100).`
        : 'Matching re-run: no NGO met the auto-assign threshold. Pick an NGO manually below.',
    },
  );
});
