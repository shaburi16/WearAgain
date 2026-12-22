/**
 * WearAgain matching engine — TRANSPARENT RULE-BASED MATCHING (not machine learning).
 *
 * Every match is explained by a 0–100 score built from seven weighted criteria.
 * The weights live in config/constants.js (MATCHING.weights) and every breakdown is
 * persisted on the DonationMatch document so donors and admins can audit the result.
 *
 * The module is deliberately modular: `scorers` below are small pure functions and
 * `rankNgosForDonation` / `runMatching` only coordinate data loading and persistence,
 * so a different ranking strategy can be swapped in later.
 */
import { Donation } from '../../models/Donation.js';
import { ClothingItem } from '../../models/ClothingItem.js';
import { Ngo } from '../../models/Ngo.js';
import { NgoRequirement } from '../../models/NgoRequirement.js';
import { DonationMatch } from '../../models/DonationMatch.js';
import {
  MATCHING,
  NGO_STATUS,
  DONATION_STATUS,
  NGO_LOAD_STATUSES,
  NOTIFICATION_TYPES,
  findCity,
} from '../../config/constants.js';
import { getSettings } from '../settings.service.js';
import { haversineKm, round1 } from '../../utils/helpers.js';
import { ApiError } from '../../utils/errors.js';
import { notifyAdmins, notifyNgoOwner } from '../notification.service.js';
import { pushStatus, notifyDonorStatus } from '../donation.service.js';

const URGENCY_RANK = { low: 1, medium: 2, high: 3, critical: 4 };
const URGENCY_FACTOR = { low: 0.8, medium: 0.9, high: 1, critical: 1 };
const CONDITION_FACTOR = { 'Brand New': 1, 'Like New': 0.92, 'Gently Used': 0.78, 'Needs Review': 0.4 };

/* ------------------------------------------------------------------ */
/* Pure text / size helpers                                            */
/* ------------------------------------------------------------------ */

function stem(word) {
  let w = String(word).toLowerCase();
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
}

const TYPE_STOPWORDS = new Set(['for', 'and', 'the', 'with', 'wear', 'item', 'items', 'clothing', 'clothes', 'kids', 'childrens', 'children']);

export function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !TYPE_STOPWORDS.has(w))
    .map(stem);
}

function tokensOverlap(a = [], b = []) {
  return a.some((x) => b.some((y) => x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y.slice(0, 4)) || y.startsWith(x.slice(0, 4))))));
}

export function normalizeSize(size = '') {
  const s = String(size).toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, '');
  if (['any', 'mixed', 'onesize', 'freesize', 'free'].includes(s)) return 'any';
  return s;
}

export function bandForScore(score) {
  return MATCHING.bands.find((b) => score >= b.min)?.key || 'low';
}

/* ------------------------------------------------------------------ */
/* Scorers (pure)                                                      */
/* ------------------------------------------------------------------ */

function scoreLocation({ pickupAddress, ngo }) {
  const weight = MATCHING.weights.location;
  const donorCity = String(pickupAddress?.city || '').trim();
  const donorState = String(pickupAddress?.state || '').trim();
  const ngoCity = String(ngo.location?.city || ngo.address?.city || '').trim();
  const ngoState = String(ngo.location?.state || ngo.address?.state || '').trim();

  const donorCoords =
    pickupAddress?.lat != null && pickupAddress?.lng != null
      ? { lat: pickupAddress.lat, lng: pickupAddress.lng }
      : findCity(donorCity, donorState);
  const ngoCoords =
    ngo.location?.lat != null && ngo.location?.lng != null ? { lat: ngo.location.lat, lng: ngo.location.lng } : findCity(ngoCity, ngoState);
  const distanceKm = donorCoords && ngoCoords ? haversineKm(donorCoords, ngoCoords) : null;

  const sameCity = donorCity && ngoCity && donorCity.toLowerCase() === ngoCity.toLowerCase();
  const servesCity =
    donorCity && Array.isArray(ngo.serviceAreas) && ngo.serviceAreas.some((c) => String(c).toLowerCase() === donorCity.toLowerCase());
  const sameState = donorState && ngoState && donorState.toLowerCase() === ngoState.toLowerCase();

  let earned = 2;
  let reason;
  if (sameCity) {
    earned = weight;
    reason = `Based in ${ngoCity} — the same city as the pickup address.`;
  } else if (servesCity) {
    earned = 17;
    reason = `Serves ${donorCity} through its collection network.`;
  } else if (sameState) {
    earned = 13;
    reason = `Located in ${ngoCity}, ${ngoState} — same state as the pickup address.`;
  } else if (distanceKm != null && distanceKm <= 100) {
    earned = 11;
    reason = `About ${distanceKm} km away in ${ngoCity} — a nearby pickup is feasible.`;
  } else if (distanceKm != null && distanceKm <= 300) {
    earned = 6;
    reason = `About ${distanceKm} km away in ${ngoCity} — farther, so pickup takes more coordination.`;
  } else {
    earned = 2;
    reason = ngoCity ? `Based in ${ngoCity}, outside the pickup area (${donorCity || 'unknown city'}).` : 'Location could not be compared.';
  }
  return { earned: round1(earned), reason, distanceKm };
}

function scoreCapacity({ activeLoad, maxOpen }) {
  const weight = MATCHING.weights.capacity;
  const capacityLeft = Math.max(0, maxOpen - activeLoad);
  let earned;
  let reason;
  if (capacityLeft >= 3) {
    earned = weight;
    reason = `Has room for more donations (${activeLoad} of ${maxOpen} open slots used).`;
  } else if (capacityLeft === 2) {
    earned = 8;
    reason = `Has limited room (${activeLoad} of ${maxOpen} open slots used).`;
  } else if (capacityLeft === 1) {
    earned = 5;
    reason = `Only one open slot left (${activeLoad} of ${maxOpen} used).`;
  } else {
    earned = 0;
    reason = `At capacity right now (${activeLoad} of ${maxOpen} open slots used) — acceptance may take longer.`;
  }
  return { earned: round1(earned), reason, capacityLeft };
}

/* ------------------------------------------------------------------ */
/* Main evaluation                                                     */
/* ------------------------------------------------------------------ */

/**
 * Evaluate how well an NGO fits a donation. Pure function — no database access.
 * @returns {{score:number, band:string, breakdown:Array, reasons:string[], requirementIds:string[],
 *            matchedQty:number, coveragePct:number, activeLoad:number, capacityLeft:number, distanceKm:number|null}}
 */
export function evaluateNgo({ items, pickupAddress, ngo, requirements = [], activeLoad = 0, maxOpen = 8 }) {
  const W = MATCHING.weights;
  const totalQty = items.reduce((sum, it) => sum + it.quantity, 0) || 1;

  const reqs = requirements
    .filter((r) => r.status === 'active' && Math.max(0, r.quantityNeeded - r.quantityFulfilled) > 0)
    .map((r) => ({
      id: String(r._id || r.id),
      category: r.category,
      itemType: r.itemType || '',
      typeTokens: tokenize(r.itemType || ''),
      sizes: (r.sizes || []).map(normalizeSize),
      urgency: r.urgency || 'medium',
      remaining: Math.max(0, r.quantityNeeded - r.quantityFulfilled),
      description: r.description || '',
    }));

  let categoryEarned = 0;
  let typeEarned = 0;
  let sizeEarned = 0;
  let matchedQty = 0;
  let conditionEarned = 0;
  const matchedReqMap = new Map();
  const missingCategories = new Set();
  const coveredCategories = new Set();
  let specificTypeExample = null;
  let sizeMismatchExample = null;

  for (const item of items) {
    const share = item.quantity / totalQty;
    const condFactor = CONDITION_FACTOR[item.condition] ?? 0.6;
    conditionEarned += W.condition * condFactor * share;

    const itemSize = normalizeSize(item.size);
    const itemTokens = tokenize(item.type);
    let best = null;

    for (const req of reqs) {
      if (req.category !== item.category) continue;
      let type = 0;
      if (!req.itemType) {
        type = W.typeSpecificity * 0.5; // general category need
      } else if (tokensOverlap(req.typeTokens, itemTokens)) {
        type = W.typeSpecificity;
      }
      let size = 0;
      if (!req.sizes.length || req.sizes.includes('any')) size = W.size;
      else if (req.sizes.includes(itemSize)) size = W.size;

      const total = type + size;
      if (
        !best ||
        total > best.total ||
        (total === best.total && URGENCY_RANK[req.urgency] > URGENCY_RANK[best.req.urgency]) ||
        (total === best.total && URGENCY_RANK[req.urgency] === URGENCY_RANK[best.req.urgency] && req.remaining > best.req.remaining)
      ) {
        best = { req, type, size, total };
      }
    }

    if (best) {
      categoryEarned += W.category * share;
      typeEarned += best.type * share;
      sizeEarned += best.size * share;
      matchedQty += item.quantity;
      matchedReqMap.set(best.req.id, best.req);
      coveredCategories.add(item.category);
      if (best.req.itemType && best.type >= W.typeSpecificity && !specificTypeExample) specificTypeExample = best.req;
      if (best.size === 0 && !sizeMismatchExample) sizeMismatchExample = { req: best.req, item };
    } else {
      missingCategories.add(item.category);
    }
  }

  // Need criterion: coverage of the donation by active requirements, scaled by urgency.
  let urgencyFactor = 0;
  let matchedDemandRemaining = 0;
  for (const req of matchedReqMap.values()) {
    urgencyFactor += URGENCY_FACTOR[req.urgency] ?? 0.9;
    matchedDemandRemaining += req.remaining;
  }
  urgencyFactor = matchedReqMap.size ? urgencyFactor / matchedReqMap.size : 0;
  const coverage = matchedQty / totalQty;
  const needEarned = W.need * coverage * urgencyFactor;

  const location = scoreLocation({ pickupAddress, ngo });
  const capacity = scoreCapacity({ activeLoad, maxOpen });

  // Build the human-readable breakdown.
  const breakdown = [
    {
      criterion: 'category',
      label: 'Clothing category',
      weight: W.category,
      earned: round1(categoryEarned),
      reason:
        coverage === 1
          ? `Active requirements cover every category in this donation (${[...coveredCategories].join(', ')}).`
          : coverage > 0
            ? `Active requirements cover ${Math.round(coverage * 100)}% of the items. Not currently needed: ${[...missingCategories].join(', ')}.`
            : `No active requirement matches these categories (${[...missingCategories].join(', ')}).`,
    },
    {
      criterion: 'typeSpecificity',
      label: 'Item type / specificity',
      weight: W.typeSpecificity,
      earned: round1(typeEarned),
      reason: specificTypeExample
        ? `Matches a specific request: “${specificTypeExample.itemType}”.`
        : matchedReqMap.size
          ? 'General category need — no specific item type requested.'
          : 'No matching request, so item type could not be compared.',
    },
    {
      criterion: 'size',
      label: 'Size suitability',
      weight: W.size,
      earned: round1(sizeEarned),
      reason:
        sizeEarned >= W.size * 0.99
          ? 'All items match the sizes the NGO asked for (or any size is accepted).'
          : sizeEarned > 0
            ? `Most items match the requested sizes${sizeMismatchExample ? `; some (e.g. ${sizeMismatchExample.item.size}) are not on the list` : ''}.`
            : sizeMismatchExample
              ? `Requested sizes (${sizeMismatchExample.req.sizes.join(', ')}) do not include ${sizeMismatchExample.item.size}.`
              : 'Sizes could not be compared.',
    },
    {
      criterion: 'condition',
      label: 'Condition suitability',
      weight: W.condition,
      earned: round1(conditionEarned),
      reason:
        conditionEarned < W.condition * 0.6
          ? 'Some items are marked “Needs Review” — the NGO will inspect them before distribution.'
          : 'The condition of the items is well suited for direct distribution.',
    },
    {
      criterion: 'need',
      label: 'Current need & urgency',
      weight: W.need,
      earned: round1(needEarned),
      reason: matchedReqMap.size
        ? `${matchedQty} of ${totalQty} items fit active requirements; average urgency is ${[...matchedReqMap.values()].map((r) => r.urgency).sort((a, b) => URGENCY_RANK[b] - URGENCY_RANK[a])[0]}${matchedDemandRemaining < matchedQty ? '; the NGO currently needs fewer pieces than you are offering' : ''}.`
        : 'None of the items fit an active requirement.',
    },
    {
      criterion: 'capacity',
      label: 'Availability & capacity',
      weight: W.capacity,
      earned: capacity.earned,
      reason: capacity.reason,
    },
    {
      criterion: 'location',
      label: 'Location & service area',
      weight: W.location,
      earned: location.earned,
      reason: location.reason,
    },
  ];

  const score = round1(breakdown.reduce((sum, b) => sum + b.earned, 0));
  const band = bandForScore(score);
  const coveragePct = Math.round(coverage * 100);

  // Plain-language reasons for donors and NGO staff.
  const reasons = [];
  const topReq = [...matchedReqMap.values()].sort((a, b) => URGENCY_RANK[b.urgency] - URGENCY_RANK[a.urgency] || b.remaining - a.remaining)[0];
  if (coverage === 1) reasons.push(`Active requirements cover all ${totalQty} item${totalQty > 1 ? 's' : ''} in this donation.`);
  else if (coverage > 0) reasons.push(`Active requirements cover ${matchedQty} of ${totalQty} items (${coveragePct}%).`);
  else reasons.push('This NGO has no active requirement matching these categories.');
  if (topReq) {
    reasons.push(
      `Currently requesting ${topReq.itemType ? `“${topReq.itemType}” (${topReq.category})` : topReq.category} — ${topReq.urgency} urgency, ${topReq.remaining} piece${topReq.remaining === 1 ? '' : 's'} still needed.`,
    );
  }
  if (missingCategories.size) reasons.push(`Not currently requesting: ${[...missingCategories].join(', ')}.`);
  reasons.push(location.reason);
  reasons.push(capacity.reason);
  if (sizeMismatchExample) reasons.push(`Size ${sizeMismatchExample.item.size} is not on the requested size list for this need.`);

  return {
    score,
    band,
    breakdown,
    reasons: reasons.slice(0, 6),
    requirementIds: [...matchedReqMap.keys()],
    matchedQty,
    coveragePct,
    activeLoad,
    capacityLeft: capacity.capacityLeft,
    distanceKm: location.distanceKm,
  };
}

/* ------------------------------------------------------------------ */
/* Database-backed ranking                                             */
/* ------------------------------------------------------------------ */

/**
 * Score every verified, active NGO for a donation and return the best candidates.
 * `excludeNgoIds` lets callers skip NGOs that already declined this donation.
 */
export async function rankNgosForDonation(donation, items, { excludeNgoIds = [], limit } = {}) {
  const settings = await getSettings();
  const pickupAddress = donation.pickupAddress || {};

  const ngoQuery = { status: NGO_STATUS.VERIFIED, acceptingDonations: true };
  if (excludeNgoIds.length) ngoQuery._id = { $nin: excludeNgoIds };
  const ngos = await Ngo.find(ngoQuery);
  if (!ngos.length) return { candidates: [], settings };

  const ngoIds = ngos.map((n) => n._id);
  const [requirements, loadRows] = await Promise.all([
    NgoRequirement.find({ ngo: { $in: ngoIds }, status: 'active' }),
    Donation.aggregate([
      { $match: { ngo: { $in: ngoIds }, status: { $in: NGO_LOAD_STATUSES } } },
      { $group: { _id: '$ngo', count: { $sum: 1 } } },
    ]),
  ]);

  const reqByNgo = new Map();
  for (const req of requirements) {
    const key = String(req.ngo);
    if (!reqByNgo.has(key)) reqByNgo.set(key, []);
    reqByNgo.get(key).push(req);
  }
  const loadByNgo = new Map(loadRows.map((r) => [String(r._id), r.count]));

  const candidates = ngos
    .map((ngo) => {
      const reqs = reqByNgo.get(String(ngo._id)) || [];
      const activeLoad = loadByNgo.get(String(ngo._id)) || 0;
      const result = evaluateNgo({
        items,
        pickupAddress,
        ngo,
        requirements: reqs,
        activeLoad,
        maxOpen: ngo.capacity?.maxOpenDonations || 8,
      });
      return { ngo, requirements: reqs, ...result };
    })
    .filter((c) => c.matchedQty > 0 && c.score >= settings.donation.minRecommendationScore)
    .sort((a, b) => b.score - a.score || a.activeLoad - b.activeLoad || String(a.ngo.orgName).localeCompare(String(b.ngo.orgName)));

  return { candidates: candidates.slice(0, limit || MATCHING.maxRecommendations), all: candidates, settings };
}

function snapshotFor(ngo, reasons) {
  return {
    ngoName: ngo.orgName,
    ngoCity: ngo.location?.city || ngo.address?.city || '',
    requiredSummary: reasons?.[0] || '',
  };
}

/**
 * Assign a donation to an NGO (automatic top pick, fallback after a decline, or manual by admin).
 * Handles the status-history trail and notifications for donor + NGO.
 */
export async function assignDonationToNgo({
  donation,
  ngo,
  matchDoc = null,
  assignedBy = 'system',
  actorUser = null,
  note = '',
  isOverride = false,
}) {
  const targetNgo = ngo?.orgName ? ngo : await Ngo.findById(ngo._id || ngo);
  if (!targetNgo) throw ApiError.notFound('The selected NGO could not be found.');

  // If another NGO currently holds the assignment, expire/override it.
  const previousActive = await DonationMatch.findOne({
    donation: donation._id,
    status: { $in: ['awaiting_acceptance', 'info_requested', 'accepted'] },
    ngo: { $ne: targetNgo._id },
  });
  if (previousActive) {
    if (previousActive.status === 'accepted') {
      throw ApiError.conflict('This donation has already been accepted by an NGO. Cancel or resolve it before reassigning.', 'ALREADY_ACCEPTED');
    }
    previousActive.status = isOverride ? 'overridden' : 'expired';
    if (isOverride) previousActive.overrideNote = note || 'Reassigned by a WearAgain administrator.';
    await previousActive.save();
  }

  let match = matchDoc;
  if (!match) {
    // Manual assignment to an NGO outside the recommendation list — evaluate it now for a transparent score.
    const items = await ClothingItem.find({ donation: donation._id });
    const [reqs, activeLoad] = await Promise.all([
      NgoRequirement.find({ ngo: targetNgo._id, status: 'active' }),
      Donation.countDocuments({ ngo: targetNgo._id, status: { $in: NGO_LOAD_STATUSES } }),
    ]);
    const result = evaluateNgo({
      items,
      pickupAddress: donation.pickupAddress || {},
      ngo: targetNgo,
      requirements: reqs,
      activeLoad,
      maxOpen: targetNgo.capacity?.maxOpenDonations || 8,
    });
    match = await DonationMatch.create({
      donation: donation._id,
      ngo: targetNgo._id,
      score: result.score,
      band: result.band,
      breakdown: result.breakdown,
      reasons: result.reasons,
      requirements: result.requirementIds,
      method: MATCHING.version,
      status: 'recommended',
      snapshot: snapshotFor(targetNgo, result.reasons),
    });
  }

  const wasOverride = previousActive && isOverride;
  match.status = 'awaiting_acceptance';
  match.assignedBy = assignedBy;
  match.assignedByUser = actorUser?._id || null;
  if (note) match.overrideNote = note;
  match.snapshot = { ...(match.snapshot || {}), ...snapshotFor(targetNgo, match.reasons) };
  await match.save();

  const historyNote =
    note ||
    (assignedBy === 'system'
      ? `Rule-based matching assigned ${targetNgo.orgName} (score ${match.score}/100).`
      : `Assigned to ${targetNgo.orgName} by the WearAgain team.`);
  pushStatus(donation, DONATION_STATUS.MATCHED, { by: actorUser?._id, byRole: actorUser?.role || 'system', note: historyNote });
  donation.ngo = targetNgo._id;
  donation.activeMatch = match._id;
  await donation.save();

  const city = targetNgo.location?.city || targetNgo.address?.city || 'their city';
  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.NGO_MATCHED,
    title: wasOverride ? `Your donation is now matched with ${targetNgo.orgName}` : `Your donation was matched with ${targetNgo.orgName}`,
    message: `${targetNgo.orgName} in ${city} has been matched to donation ${donation.code}. They will review it and confirm a pickup slot soon.`,
  });
  await notifyNgoOwner(targetNgo, {
    type: NOTIFICATION_TYPES.NGO_MATCHED,
    title: 'New donation matched to your organisation',
    message: `${donation.code} (${donation.totalQuantity} items) is waiting for your review.`,
    link: '/ngo/incoming',
    meta: { donationId: String(donation._id) },
  });

  return { match, ngo: targetNgo, overridden: Boolean(wasOverride) };
}

/**
 * Run the matching engine for a donation, persist recommendations and auto-assign
 * the top NGO when its score meets the platform threshold.
 */
export async function runMatching(donation, { autoAssign = true } = {}) {
  const items = await ClothingItem.find({ donation: donation._id });
  const priorRejected = await DonationMatch.find({ donation: donation._id, status: 'rejected' }).select('ngo');
  const excludeNgoIds = priorRejected.map((m) => m.ngo);

  const { candidates, settings } = await rankNgosForDonation(donation, items, { excludeNgoIds });

  // Fresh run: previous un-actioned recommendations are stale.
  await DonationMatch.updateMany({ donation: donation._id, status: 'recommended' }, { $set: { status: 'expired' } });

  const created = [];
  for (const c of candidates) {
    // eslint-disable-next-line no-await-in-loop
    const doc = await DonationMatch.create({
      donation: donation._id,
      ngo: c.ngo._id,
      score: c.score,
      band: c.band,
      breakdown: c.breakdown,
      reasons: c.reasons,
      requirements: c.requirementIds,
      method: MATCHING.version,
      status: 'recommended',
      snapshot: snapshotFor(c.ngo, c.reasons),
    });
    created.push({ doc, candidate: c });
  }

  const top = created[0];
  if (top && autoAssign && top.candidate.score >= settings.donation.autoMatchThreshold) {
    const { match } = await assignDonationToNgo({
      donation,
      ngo: top.candidate.ngo,
      matchDoc: top.doc,
      assignedBy: 'system',
      note: `Rule-based matching assigned ${top.candidate.ngo.orgName} automatically (score ${top.candidate.score}/100).`,
    });
    return { assigned: true, match, matches: created.map((c) => c.doc) };
  }

  // No confident match — queue for manual review by the admin team.
  donation.ngo = null;
  donation.activeMatch = null;
  if (donation.status !== DONATION_STATUS.UNDER_REVIEW) {
    pushStatus(donation, DONATION_STATUS.UNDER_REVIEW, {
      byRole: 'system',
      note:
        created.length > 0
          ? 'Best available match scored below the auto-assign threshold — queued for a WearAgain team review.'
          : 'No verified NGO currently has a matching active requirement — queued for a WearAgain team review.',
    });
    await notifyDonorStatus(donation, {
      type: NOTIFICATION_TYPES.DONATION_SUBMITTED,
      title: `Donation ${donation.code} is being reviewed`,
      message:
        'Thanks for your patience — our team is reviewing your donation to find the right NGO. You will be notified as soon as it is matched.',
    });
    await notifyAdmins({
      type: NOTIFICATION_TYPES.DONATION_SUBMITTED,
      title: 'Donation needs manual matching',
      message: `${donation.code} could not be auto-matched (${created.length ? `top score ${created[0].doc.score}/100` : 'no NGO requirement matched'}). Please review it in Donation Matching.`,
      link: '/admin/matching',
      meta: { donationId: String(donation._id) },
    });
  }
  await donation.save();
  return { assigned: false, match: null, matches: created.map((c) => c.doc) };
}

/**
 * Called when an NGO declines a matched donation: try the next-best existing
 * recommendation, otherwise return the donation to the manual review queue.
 */
export async function handleNgoRejection({ donation, match, reason, actorUser }) {
  const ngo = await Ngo.findById(match.ngo);
  const ngoName = match.snapshot?.ngoName || ngo?.orgName || 'The NGO';

  match.status = 'rejected';
  match.rejectionReason = reason;
  match.rejectedAt = new Date();
  match.assignedByUser = actorUser?._id || match.assignedByUser;
  await match.save();

  donation.ngo = null;
  donation.activeMatch = null;

  // Try the next best pre-computed recommendation that is still valid.
  const backups = await DonationMatch.find({
    donation: donation._id,
    _id: { $ne: match._id },
    status: 'recommended',
  }).sort({ score: -1 });

  for (const backup of backups) {
    // eslint-disable-next-line no-await-in-loop
    const backupNgo = await Ngo.findById(backup.ngo);
    if (backupNgo && backupNgo.status === NGO_STATUS.VERIFIED && backupNgo.acceptingDonations) {
      pushStatus(donation, DONATION_STATUS.UNDER_REVIEW, {
        by: actorUser?._id,
        byRole: 'ngo',
        note: `${ngoName} declined this donation: ${reason}. Re-running matching for the next best NGO.`,
      });
      const reassigned = await assignDonationToNgo({
        donation,
        ngo: backupNgo,
        matchDoc: backup,
        assignedBy: 'system',
        note: `${backupNgo.orgName} auto-assigned after ${ngoName} declined the donation.`,
      });
      return { ...reassigned, reassigned: true };
    }
  }

  pushStatus(donation, DONATION_STATUS.UNDER_REVIEW, {
    by: actorUser?._id,
    byRole: 'ngo',
    note: `${ngoName} declined this donation: ${reason}. No other automatic match was available — queued for manual review.`,
  });
  await donation.save();

  await notifyDonorStatus(donation, {
    type: NOTIFICATION_TYPES.DONATION_REJECTED,
    title: `${ngoName} couldn't accept donation ${donation.code}`,
    message: `Reason shared: “${reason}”. Don't worry — our team is now finding another suitable NGO for your clothes.`,
  });
  await notifyAdmins({
    type: NOTIFICATION_TYPES.DONATION_REJECTED,
    title: 'Donation declined by NGO — needs manual matching',
    message: `${donation.code} was declined by ${ngoName} (${reason}). No backup match was available.`,
    link: '/admin/matching',
    meta: { donationId: String(donation._id) },
  });

  return { reassigned: false, match, ngo: null };
}

/** Mark every other active/recommended match for a donation as expired (e.g. after acceptance). */
export async function expireOtherMatches(donationId, exceptMatchId) {
  await DonationMatch.updateMany(
    { donation: donationId, _id: { $ne: exceptMatchId }, status: { $in: ['recommended', 'awaiting_acceptance', 'info_requested'] } },
    { $set: { status: 'expired' } },
  );
}

/** Fetch ranked matches for display on an existing donation without persisting anything. */
export async function previewMatchesForDonation(donation, items) {
  const rejected = await DonationMatch.find({ donation: donation._id, status: 'rejected' }).select('ngo');
  const { candidates } = await rankNgosForDonation(donation, items, { excludeNgoIds: rejected.map((m) => m.ngo) });
  return candidates.map((c) => ({
    ngo: c.ngo,
    score: c.score,
    band: c.band,
    breakdown: c.breakdown,
    reasons: c.reasons,
    requirementIds: c.requirementIds,
    matchedQty: c.matchedQty,
    coveragePct: c.coveragePct,
    distanceKm: c.distanceKm,
    activeLoad: c.activeLoad,
    capacityLeft: c.capacityLeft,
  }));
}
