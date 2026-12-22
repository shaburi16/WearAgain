import { Donation } from '../models/Donation.js';
import { ClothingItem } from '../models/ClothingItem.js';
import { DonationMatch } from '../models/DonationMatch.js';
import { AiScan } from '../models/AiScan.js';
import { Pickup } from '../models/Pickup.js';
import { Delivery } from '../models/Delivery.js';
import {
  DONATION_STATUS,
  ACTIVE_DONATION_STATUSES,
  MATCHING,
  NOTIFICATION_TYPES,
} from '../config/constants.js';
import { asyncHandler, ok, created, buildMeta, parsePagination, escapeRegex } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';
import { generateDonationCode } from '../services/ids.service.js';
import { getSettings, getActiveCategoryNames } from '../services/settings.service.js';
import { runMatching, previewMatchesForDonation } from '../services/matching/engine.js';
import { pushStatus, notifyDonorStatus } from '../services/donation.service.js';
import { DONATION_POPULATE, getDonationExtras } from '../services/donationExtras.service.js';
import { serializeDonation, serializeMatch } from '../utils/serializers.js';
import { toCalendarDate, calendarDaysFromToday } from '../utils/helpers.js';
import { notifyNgoOwner } from '../services/notification.service.js';

const ALLOWED_IMAGE_URL = /^(\/uploads\/[a-z0-9_-]+\/[a-zA-Z0-9._-]+|https:\/\/res\.cloudinary\.com\/.+)$/;

function ngoMatchCard(ngo, { activeLoad = 0, capacityLeft = 0 } = {}) {
  return {
    id: String(ngo._id),
    orgName: ngo.orgName,
    slug: ngo.slug,
    city: ngo.location?.city || ngo.address?.city || '',
    state: ngo.location?.state || ngo.address?.state || '',
    description: ngo.description,
    focusAreas: ngo.focusAreas || [],
    serviceAreas: ngo.serviceAreas || [],
    acceptingDonations: ngo.acceptingDonations,
    capacity: { maxOpenDonations: ngo.capacity?.maxOpenDonations || 8 },
    activeLoad,
    capacityLeft,
  };
}

/* ------------------------------------------------------------------ */
/* POST /api/donations                                                 */
/* ------------------------------------------------------------------ */

function validateItemPayload(items, settings, activeCategories) {
  const fieldErrors = [];
  if (items.length > settings.donation.maxItemsPerDonation) {
    fieldErrors.push({
      field: 'items',
      message: `A single donation can include up to ${settings.donation.maxItemsPerDonation} items. Please split it into two donations.`,
    });
  }
  items.forEach((item, index) => {
    if (!activeCategories.includes(item.category)) {
      fieldErrors.push({ field: `items.${index}.category`, message: `"${item.category}" is not an active category.` });
    }
    if (item.images.length > settings.donation.maxImagesPerItem) {
      fieldErrors.push({ field: `items.${index}.images`, message: `Upload up to ${settings.donation.maxImagesPerItem} images per item.` });
    }
    item.images.forEach((img, imgIndex) => {
      if (!ALLOWED_IMAGE_URL.test(img.url)) {
        fieldErrors.push({ field: `items.${index}.images.${imgIndex}`, message: 'This image was not uploaded through WearAgain. Please re-upload it.' });
      }
    });
  });
  return fieldErrors;
}

function pickupDateError(dateValue, settings) {
  const daysAhead = calendarDaysFromToday(dateValue);
  const { minPickupLeadDays, maxPickupLeadDays } = settings.donation;
  if (daysAhead < minPickupLeadDays || daysAhead > maxPickupLeadDays) {
    return {
      field: 'preferredPickupDate',
      message:
        minPickupLeadDays > 0
          ? `Choose a pickup date between ${minPickupLeadDays} and ${maxPickupLeadDays} days from today.`
          : `Choose a pickup date within the next ${maxPickupLeadDays} days.`,
    };
  }
  return null;
}

/** Validate AI scan references — a donor may only attach scans that belong to them. */
async function ownedScansFor(items, userId) {
  const scanIds = items.map((i) => i.aiScan?.scanId).filter(Boolean);
  const ownedScans = scanIds.length ? await AiScan.find({ _id: { $in: scanIds }, user: userId }).select('_id') : [];
  return new Set(ownedScans.map((s) => String(s._id)));
}

function buildItemDocs(donation, items, userId, ownedScanSet) {
  return items.map((item) => {
    const scan = item.aiScan && item.aiScan.scanId && ownedScanSet.has(String(item.aiScan.scanId)) ? item.aiScan : null;
    return {
      donation: donation._id,
      owner: userId,
      category: item.category,
      type: item.type,
      size: item.size,
      quantity: item.quantity,
      condition: item.condition,
      color: item.color || '',
      description: item.description || '',
      images: item.images.map((img) => ({ url: img.url, publicId: img.publicId || '', storage: img.storage || 'local' })),
      aiScan: scan
        ? {
            scanId: scan.scanId,
            provider: scan.provider || 'gemini',
            category: scan.category || '',
            type: scan.type || '',
            color: scan.color || '',
            condition: scan.condition || '',
            confidence: scan.confidence || 0,
            details: scan.details || [],
            applied: Boolean(scan.applied),
          }
        : { provider: 'manual', applied: false },
      donorConfirmed: true,
    };
  });
}

async function replaceDonationItems(donation, items, userId, ownedScanSet) {
  const itemDocs = await ClothingItem.insertMany(buildItemDocs(donation, items, userId, ownedScanSet));
  donation.items = itemDocs.map((d) => d._id);
  donation.totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  donation.itemCount = items.length;
  await donation.save();
  return itemDocs;
}

async function loadDonorDonationForResponse(donationId) {
  const fresh = await Donation.findById(donationId).populate(DONATION_POPULATE);
  const { timeline } = await getDonationExtras(fresh, { includeMatches: false });
  return { fresh, timeline };
}

export const createDonation = asyncHandler(async (req, res) => {
  const body = req.body;
  const settings = await getSettings();
  const activeCategories = await getActiveCategoryNames();

  const fieldErrors = validateItemPayload(body.items, settings, activeCategories);
  const dateErr = pickupDateError(body.preferredPickupDate, settings);
  if (dateErr) fieldErrors.push(dateErr);
  if (fieldErrors.length) throw ApiError.validation(fieldErrors);

  const ownedScanSet = await ownedScansFor(body.items, req.user._id);
  const code = await generateDonationCode();
  const now = new Date();
  const totalQuantity = body.items.reduce((sum, item) => sum + item.quantity, 0);

  if (body.saveAsDraft) {
    const draft = await Donation.create({
      code,
      donor: req.user._id,
      items: [],
      totalQuantity,
      itemCount: body.items.length,
      pickupAddress: body.pickupAddress,
      preferredPickupDate: toCalendarDate(body.preferredPickupDate),
      preferredPickupSlot: body.preferredPickupSlot,
      instructions: body.instructions || '',
      status: DONATION_STATUS.DRAFT,
      statusHistory: [],
    });
    await replaceDonationItems(draft, body.items, req.user._id, ownedScanSet);
    const { fresh, timeline } = await loadDonorDonationForResponse(draft._id);
    return created(res, { donation: serializeDonation(fresh, { detail: true }), timeline }, { message: `Draft ${fresh.code} saved. Submit it whenever you are ready for NGO matching.` });
  }

  const donation = await Donation.create({
    code,
    donor: req.user._id,
    items: [],
    totalQuantity,
    itemCount: body.items.length,
    pickupAddress: body.pickupAddress,
    preferredPickupDate: toCalendarDate(body.preferredPickupDate),
    preferredPickupSlot: body.preferredPickupSlot,
    instructions: body.instructions || '',
    status: DONATION_STATUS.SUBMITTED,
    submittedAt: now,
    statusHistory: [{ status: DONATION_STATUS.SUBMITTED, at: now, by: req.user._id, byRole: 'donor', note: 'Donation submitted by donor.' }],
  });
  await replaceDonationItems(donation, body.items, req.user._id, ownedScanSet);

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.DONATION_SUBMITTED,
    title: `Donation ${donation.code} submitted`,
    message: `We received ${totalQuantity} item${totalQuantity === 1 ? '' : 's'} in ${donation.itemCount} entr${donation.itemCount === 1 ? 'y' : 'ies'}. NGO matching is running now.`,
  });

  // Run the rule-based matching engine (persists recommendations, auto-assigns above threshold).
  const result = await runMatching(donation);
  const { fresh, timeline } = await loadDonorDonationForResponse(donation._id);

  const message = result.assigned
    ? `Donation submitted! Based on the rule-based match score, it has been assigned to ${result.match.snapshot?.ngoName || 'a verified NGO'}.`
    : 'Donation submitted! No NGO met the auto-match threshold yet, so our team will review and match it manually.';

  return created(
    res,
    { donation: serializeDonation(fresh, { detail: true }), timeline, assigned: result.assigned, match: serializeMatch(result.match) },
    { message },
  );
});

/* ------------------------------------------------------------------ */
/* Drafts: PATCH /api/donations/:id, POST /:id/submit, DELETE /:id     */
/* ------------------------------------------------------------------ */

export const updateDraft = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id });
  if (!donation) throw ApiError.notFound('Donation not found.');
  if (donation.status !== DONATION_STATUS.DRAFT) {
    throw ApiError.conflict('Only draft donations can be edited. Submitted donations are locked while they are reviewed or matched.', 'NOT_A_DRAFT');
  }

  const body = req.body;
  const settings = await getSettings();
  const activeCategories = await getActiveCategoryNames();
  const fieldErrors = [];
  if (body.preferredPickupDate !== undefined) {
    const err = pickupDateError(body.preferredPickupDate, settings);
    if (err) fieldErrors.push(err);
  }
  if (body.items !== undefined) fieldErrors.push(...validateItemPayload(body.items, settings, activeCategories));
  if (fieldErrors.length) throw ApiError.validation(fieldErrors);

  if (body.pickupAddress !== undefined) donation.pickupAddress = body.pickupAddress;
  if (body.preferredPickupDate !== undefined) donation.preferredPickupDate = toCalendarDate(body.preferredPickupDate);
  if (body.preferredPickupSlot !== undefined) donation.preferredPickupSlot = body.preferredPickupSlot;
  if (body.instructions !== undefined) donation.instructions = body.instructions;

  if (body.items !== undefined) {
    const ownedScanSet = await ownedScansFor(body.items, req.user._id);
    const oldItemIds = [...donation.items];
    await replaceDonationItems(donation, body.items, req.user._id, ownedScanSet);
    if (oldItemIds.length) await ClothingItem.deleteMany({ _id: { $in: oldItemIds } });
  } else {
    await donation.save();
  }

  const { fresh, timeline } = await loadDonorDonationForResponse(donation._id);
  return ok(res, { donation: serializeDonation(fresh, { detail: true }), timeline }, { message: 'Draft updated.' });
});

export const submitDraft = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id });
  if (!donation) throw ApiError.notFound('Donation not found.');
  if (donation.status !== DONATION_STATUS.DRAFT) throw ApiError.conflict('This donation has already been submitted.', 'NOT_A_DRAFT');

  const settings = await getSettings();
  const activeCategories = await getActiveCategoryNames();
  const items = await ClothingItem.find({ donation: donation._id });
  const fieldErrors = [];
  if (!items.length) fieldErrors.push({ field: 'items', message: 'Add at least one clothing item before submitting.' });
  const invalidCategory = items.find((i) => !activeCategories.includes(i.category));
  if (invalidCategory) {
    fieldErrors.push({ field: 'items', message: `"${invalidCategory.category}" is no longer an active category. Please edit the item before submitting.` });
  }
  if (items.length > settings.donation.maxItemsPerDonation) {
    fieldErrors.push({ field: 'items', message: `A single donation can include up to ${settings.donation.maxItemsPerDonation} items.` });
  }
  const dateErr = pickupDateError(donation.preferredPickupDate, settings);
  if (dateErr) fieldErrors.push({ ...dateErr, message: `Your saved pickup date is no longer valid. ${dateErr.message}` });
  if (fieldErrors.length) throw ApiError.validation(fieldErrors);

  const now = new Date();
  pushStatus(donation, DONATION_STATUS.SUBMITTED, { by: req.user._id, byRole: 'donor', note: 'Draft donation submitted by donor.' });
  donation.submittedAt = now;
  await donation.save();

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.DONATION_SUBMITTED,
    title: `Donation ${donation.code} submitted`,
    message: `We received ${donation.totalQuantity} item${donation.totalQuantity === 1 ? '' : 's'} in ${donation.itemCount} entr${donation.itemCount === 1 ? 'y' : 'ies'}. NGO matching is running now.`,
  });

  const result = await runMatching(donation);
  const { fresh, timeline } = await loadDonorDonationForResponse(donation._id);
  const message = result.assigned
    ? `Donation submitted! Based on the rule-based match score, it has been assigned to ${result.match.snapshot?.ngoName || 'a verified NGO'}.`
    : 'Donation submitted! No NGO met the auto-match threshold yet, so our team will review and match it manually.';

  return ok(
    res,
    { donation: serializeDonation(fresh, { detail: true }), timeline, assigned: result.assigned, match: serializeMatch(result.match) },
    { message },
  );
});

export const deleteDraft = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id });
  if (!donation) throw ApiError.notFound('Donation not found.');
  if (donation.status !== DONATION_STATUS.DRAFT) {
    throw ApiError.conflict('Only drafts can be deleted. Submitted donations can be cancelled from the donation page instead.', 'NOT_A_DRAFT');
  }
  await ClothingItem.deleteMany({ donation: donation._id });
  await Donation.deleteOne({ _id: donation._id });
  return ok(res, null, { message: `Draft ${donation.code} deleted.` });
});

/* ------------------------------------------------------------------ */
/* GET /api/donations (donor's own)                                    */
/* ------------------------------------------------------------------ */

export const listMyDonations = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 8, maxLimit: 50 });
  const { status, search, sort } = req.query;
  const filter = { donor: req.user._id };

  if (status === 'active') filter.status = { $in: ACTIVE_DONATION_STATUSES };
  else if (status === 'history') filter.status = { $in: [DONATION_STATUS.COMPLETED, DONATION_STATUS.REJECTED, DONATION_STATUS.CANCELLED] };
  else if (status) filter.status = status;

  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const itemDonationIds = await ClothingItem.find({ owner: req.user._id, $or: [{ type: rx }, { category: rx }, { color: rx }] }).distinct('donation');
    filter.$or = [{ code: rx }, { _id: { $in: itemDonationIds } }];
  }

  const sortSpec = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, quantity: { totalQuantity: -1, createdAt: -1 } }[sort];
  const [donations, total, statusRows] = await Promise.all([
    Donation.find(filter).sort(sortSpec).skip(skip).limit(limit).populate(DONATION_POPULATE),
    Donation.countDocuments(filter),
    Donation.aggregate([{ $match: { donor: req.user._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);

  const counts = { all: 0, active: 0, completed: 0, draft: 0 };
  for (const row of statusRows) {
    counts.all += row.count;
    if (ACTIVE_DONATION_STATUSES.includes(row._id)) counts.active += row.count;
    if (row._id === DONATION_STATUS.COMPLETED) counts.completed += row.count;
    if (row._id === DONATION_STATUS.DRAFT) counts.draft += row.count;
  }

  return ok(res, { donations: donations.map((d) => serializeDonation(d)), counts }, { meta: buildMeta(total, page, limit) });
});

/* ------------------------------------------------------------------ */
/* GET /api/donations/:id                                              */
/* ------------------------------------------------------------------ */

export const getMyDonation = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id }).populate(DONATION_POPULATE);
  if (!donation) throw ApiError.notFound('Donation not found.');
  const extras = await getDonationExtras(donation, { includeMatches: true, includeDistribution: true });
  return ok(res, { donation: serializeDonation(donation, { detail: true }), ...extras });
});

/* ------------------------------------------------------------------ */
/* POST /api/donations/:id/cancel                                      */
/* ------------------------------------------------------------------ */

export const cancelMyDonation = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id }).populate('activeMatch').populate('ngo');
  if (!donation) throw ApiError.notFound('Donation not found.');

  const reason = req.body.reason || '';
  if (![DONATION_STATUS.SUBMITTED, DONATION_STATUS.UNDER_REVIEW, DONATION_STATUS.MATCHED].includes(donation.status)) {
    throw ApiError.conflict(
      'This donation can no longer be cancelled because a pickup has already been scheduled or completed. Please contact support for help.',
      'CANNOT_CANCEL',
    );
  }
  if (donation.activeMatch && donation.activeMatch.status === 'accepted') {
    throw ApiError.conflict('The NGO has already accepted this donation. Please contact support to cancel it.', 'ALREADY_ACCEPTED');
  }

  const ngo = donation.ngo;
  if (donation.activeMatch && ['awaiting_acceptance', 'info_requested'].includes(donation.activeMatch.status)) {
    await DonationMatch.updateOne({ _id: donation.activeMatch._id }, { $set: { status: 'withdrawn' } });
  }
  await DonationMatch.updateMany(
    { donation: donation._id, status: { $in: ['recommended', 'awaiting_acceptance', 'info_requested'] } },
    { $set: { status: 'expired' } },
  );

  pushStatus(donation, DONATION_STATUS.CANCELLED, {
    by: req.user._id,
    byRole: 'donor',
    note: reason ? `Cancelled by donor: ${reason}` : 'Cancelled by donor.',
  });
  donation.ngo = null;
  donation.activeMatch = null;
  donation.cancellation = { reason, by: 'donor', at: new Date() };
  await donation.save();

  if (ngo) {
    await notifyNgoOwner(ngo, {
      type: NOTIFICATION_TYPES.DONATION_CANCELLED,
      title: 'Donation cancelled by donor',
      message: `Donation ${donation.code} was cancelled by the donor before pickup. No action is needed.`,
      link: '/ngo/overview',
      meta: { donationId: String(donation._id) },
    });
  }
  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.DONATION_CANCELLED,
    title: `Donation ${donation.code} cancelled`,
    message: 'Your donation has been cancelled. You can create a new donation whenever you are ready.',
    email: false,
  });

  const fresh = await Donation.findById(donation._id).populate(DONATION_POPULATE);
  const extras = await getDonationExtras(fresh, { includeMatches: true, includeDistribution: true });
  return ok(res, { donation: serializeDonation(fresh, { detail: true }), ...extras }, { message: 'Donation cancelled.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/donations/:id/matches                                      */
/* ------------------------------------------------------------------ */

export const getDonationMatches = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id }).populate(DONATION_POPULATE);
  if (!donation) throw ApiError.notFound('Donation not found.');

  const settings = await getSettings();
  const searching = [DONATION_STATUS.SUBMITTED, DONATION_STATUS.UNDER_REVIEW].includes(donation.status);
  const saved = await DonationMatch.find({ donation: donation._id })
    .populate('ngo', 'orgName slug location address focusAreas serviceAreas acceptingDonations capacity description')
    .sort({ createdAt: -1 });

  let recommendations = [];
  if (searching) {
    const candidates = await previewMatchesForDonation(donation, donation.items);
    recommendations = candidates.map((c) => ({
      ngo: ngoMatchCard(c.ngo, { activeLoad: c.activeLoad, capacityLeft: c.capacityLeft }),
      score: c.score,
      band: c.band,
      breakdown: c.breakdown,
      reasons: c.reasons,
      matchedQty: c.matchedQty,
      coveragePct: c.coveragePct,
      distanceKm: c.distanceKm,
      requirementIds: c.requirementIds,
    }));
  }

  return ok(res, {
    donation: serializeDonation(donation),
    mode: searching ? 'searching' : 'assigned',
    recommendations,
    savedMatches: saved.map((m) => serializeMatch(m)),
    matching: {
      type: 'rule-based',
      version: MATCHING.version,
      weights: MATCHING.weights,
      autoAssignThreshold: settings.donation.autoMatchThreshold,
      minRecommendationScore: settings.donation.minRecommendationScore,
    },
  });
});

/* ------------------------------------------------------------------ */
/* POST /api/donations/:id/refresh-matches                             */
/* ------------------------------------------------------------------ */

export const refreshDonationMatches = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id });
  if (!donation) throw ApiError.notFound('Donation not found.');
  if (![DONATION_STATUS.SUBMITTED, DONATION_STATUS.UNDER_REVIEW].includes(donation.status)) {
    throw ApiError.conflict('Matching has already been completed for this donation.', 'MATCHING_LOCKED');
  }

  const result = await runMatching(donation);
  return ok(
    res,
    { assigned: result.assigned },
    {
      message: result.assigned
        ? `Good news — your donation has now been matched with ${result.match.snapshot?.ngoName || 'a verified NGO'}.`
        : 'Matching ran again, but no NGO meets the auto-match threshold yet. Your donation stays in the review queue.',
    },
  );
});

/* ------------------------------------------------------------------ */
/* POST /api/donations/:id/info-response                               */
/* ------------------------------------------------------------------ */

export const respondToInfoRequest = asyncHandler(async (req, res) => {
  const donation = await Donation.findOne({ _id: req.params.id, donor: req.user._id }).populate('activeMatch').populate('ngo');
  if (!donation) throw ApiError.notFound('Donation not found.');
  if (!donation.activeMatch || donation.activeMatch.status !== 'info_requested') {
    throw ApiError.conflict('There is no pending information request for this donation.', 'NO_INFO_REQUEST');
  }

  const match = await DonationMatch.findById(donation.activeMatch._id);
  match.infoRequest.response = req.body.message;
  match.infoRequest.respondedAt = new Date();
  match.status = 'awaiting_acceptance';
  await match.save();

  if (donation.ngo) {
    await notifyNgoOwner(donation.ngo, {
      type: NOTIFICATION_TYPES.INFO_RESPONSE,
      title: 'Donor replied to your information request',
      message: `${donation.code}: “${req.body.message.slice(0, 180)}”`,
      link: '/ngo/incoming',
      meta: { donationId: String(donation._id) },
    });
  }

  const populated = await DonationMatch.findById(match._id).populate('ngo', 'orgName slug location');
  return ok(res, { match: serializeMatch(populated) }, { message: 'Your reply has been sent to the NGO.' });
});

/* ------------------------------------------------------------------ */
/* GET /api/donations/summary (dashboard overview extras)              */
/* ------------------------------------------------------------------ */

export const getDonorOverview = asyncHandler(async (req, res) => {
  const donorId = req.user._id;
  const now = new Date();
  const [statusRows, quantityAgg, upcomingPickups, recentDonations, deliveredAgg, distributionsAgg, pendingMatches] = await Promise.all([
    Donation.aggregate([{ $match: { donor: donorId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Donation.aggregate([
      { $match: { donor: donorId, status: { $in: [DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: null, items: { $sum: '$totalQuantity' } } },
    ]),
    Pickup.find({ donor: donorId, status: { $in: ['scheduled', 'rescheduled'] }, scheduledDate: { $gte: new Date(now.getTime() - 24 * 3600 * 1000) } })
      .sort({ scheduledDate: 1 })
      .limit(3)
      .populate({ path: 'donation', select: 'code totalQuantity status' })
      .populate({ path: 'ngo', select: 'orgName location slug' }),
    Donation.find({ donor: donorId }).sort({ createdAt: -1 }).limit(5).populate(DONATION_POPULATE),
    Donation.aggregate([
      { $match: { donor: donorId, status: DONATION_STATUS.COMPLETED } },
      { $group: { _id: null, items: { $sum: '$totalQuantity' }, donations: { $sum: 1 } } },
    ]),
    // People reached attributed to this donor via distribution records linked to their donations.
    (async () => {
      const completedIds = await Donation.find({ donor: donorId, status: DONATION_STATUS.COMPLETED }).distinct('_id');
      if (!completedIds.length) return [];
      const { DistributionRecord } = await import('../models/DistributionRecord.js');
      return DistributionRecord.aggregate([
        { $match: { donation: { $in: completedIds } } },
        { $group: { _id: null, people: { $sum: '$beneficiaryCount' } } },
      ]);
    })(),
    DonationMatch.countDocuments({
      donation: { $in: await Donation.find({ donor: donorId, status: { $in: [DONATION_STATUS.SUBMITTED, DONATION_STATUS.UNDER_REVIEW] } }).distinct('_id') },
      status: 'recommended',
    }),
  ]);

  const counts = {
    total: 0,
    submitted: 0,
    under_review: 0,
    matched: 0,
    pickup_scheduled: 0,
    picked_up: 0,
    in_transit: 0,
    delivered: 0,
    completed: 0,
    rejected: 0,
    cancelled: 0,
    draft: 0,
  };
  for (const row of statusRows) {
    counts[row._id] = row.count;
    counts.total += row.count;
  }
  const pending = counts.submitted + counts.under_review + counts.matched + counts.pickup_scheduled + counts.picked_up + counts.in_transit + counts.delivered;

  return ok(res, {
    counts: {
      total: counts.total,
      pending,
      completed: counts.completed,
      inProgress: counts.pickup_scheduled + counts.picked_up + counts.in_transit + counts.delivered,
      awaitingMatch: counts.submitted + counts.under_review,
    },
    itemsDonated: deliveredAgg[0]?.items || 0,
    itemsAsDelivered: quantityAgg[0]?.items || 0,
    completedDonations: deliveredAgg[0]?.donations || 0,
    peopleReached: distributionsAgg[0]?.people || 0,
    awaitingResponse: pendingMatches,
    upcomingPickups: upcomingPickups.map((p) => ({
      id: String(p._id),
      scheduledDate: p.scheduledDate,
      slot: p.slot,
      status: p.status,
      donation: p.donation ? { id: String(p.donation._id), code: p.donation.code, totalQuantity: p.donation.totalQuantity, status: p.donation.status } : null,
      ngo: p.ngo ? { id: String(p.ngo._id), orgName: p.ngo.orgName } : null,
    })),
    recentDonations: recentDonations.map((d) => serializeDonation(d)),
  });
});
