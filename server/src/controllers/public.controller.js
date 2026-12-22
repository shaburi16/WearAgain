import { Donation } from '../models/Donation.js';
import { ClothingItem } from '../models/ClothingItem.js';
import { Ngo } from '../models/Ngo.js';
import { NgoRequirement } from '../models/NgoRequirement.js';
import { DistributionRecord } from '../models/DistributionRecord.js';
import { Feedback } from '../models/Feedback.js';
import { DONATION_STATUS, NGO_STATUS, NGO_LOAD_STATUSES, SUCCESS_STATUSES } from '../config/constants.js';
import { asyncHandler, ok, buildMeta, parsePagination, escapeRegex } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';
import { serializeNgoPublic, serializeRequirement } from '../utils/serializers.js';
import { getPublicSettings as loadPublicSettings, getActiveCategories } from '../services/settings.service.js';

/** Real impact numbers computed from the database — never hardcoded. */
async function computePlatformStats() {
  const [clothesAgg, donors, verifiedNgos, successful, peopleAgg, distributedAgg, demoDonations, demoNgos, cityAgg] = await Promise.all([
    Donation.aggregate([
      { $match: { status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: null, clothes: { $sum: '$totalQuantity' } } },
    ]),
    // Donors = accounts that have submitted at least one donation.
    Donation.distinct('donor', { status: { $ne: DONATION_STATUS.DRAFT } }).then((ids) => ids.length),
    Ngo.countDocuments({ status: NGO_STATUS.VERIFIED }),
    Donation.countDocuments({ status: DONATION_STATUS.COMPLETED }),
    DistributionRecord.aggregate([{ $group: { _id: null, people: { $sum: '$beneficiaryCount' } } }]),
    DistributionRecord.aggregate([{ $group: { _id: null, items: { $sum: '$totalQuantity' } } }]),
    Donation.countDocuments({ isDemo: true }),
    Ngo.countDocuments({ isDemo: true }),
    Ngo.distinct('location.city', { status: NGO_STATUS.VERIFIED, 'location.city': { $nin: ['', null] } }),
  ]);

  return {
    totalClothesDonated: clothesAgg[0]?.clothes || 0,
    totalDonors: donors,
    verifiedNgos,
    successfulDonations: successful,
    peopleReached: peopleAgg[0]?.people || 0,
    itemsDistributed: distributedAgg[0]?.items || 0,
    citiesServed: cityAgg.length,
    includesDemoData: demoDonations > 0 || demoNgos > 0,
    updatedAt: new Date(),
  };
}

export const getPublicStats = asyncHandler(async (_req, res) => {
  const stats = await computePlatformStats();
  return ok(res, stats);
});

/** Batch-load the data needed to render NGO cards. */
async function buildNgoCards(ngos) {
  const ids = ngos.map((n) => n._id);
  if (!ids.length) return [];
  const [requirements, loadRows, receivedRows, distRows] = await Promise.all([
    NgoRequirement.find({ ngo: { $in: ids }, status: 'active' }).sort({ urgency: -1, createdAt: 1 }),
    Donation.aggregate([
      { $match: { ngo: { $in: ids }, status: { $in: NGO_LOAD_STATUSES } } },
      { $group: { _id: '$ngo', count: { $sum: 1 } } },
    ]),
    Donation.aggregate([
      { $match: { ngo: { $in: ids }, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: '$ngo', donations: { $sum: 1 }, items: { $sum: '$totalQuantity' } } },
    ]),
    DistributionRecord.aggregate([
      { $match: { ngo: { $in: ids } } },
      { $group: { _id: '$ngo', people: { $sum: '$beneficiaryCount' }, distributed: { $sum: '$totalQuantity' } } },
    ]),
  ]);

  const reqByNgo = new Map();
  for (const r of requirements) {
    const key = String(r.ngo);
    if (!reqByNgo.has(key)) reqByNgo.set(key, []);
    reqByNgo.get(key).push(r);
  }
  const loadByNgo = new Map(loadRows.map((r) => [String(r._id), r.count]));
  const receivedByNgo = new Map(receivedRows.map((r) => [String(r._id), r]));
  const distByNgo = new Map(distRows.map((r) => [String(r._id), r]));

  return ngos.map((ngo) => {
    const key = String(ngo._id);
    const received = receivedByNgo.get(key) || { donations: 0, items: 0 };
    const dist = distByNgo.get(key) || { people: 0, distributed: 0 };
    return serializeNgoPublic(ngo, {
      requirements: reqByNgo.get(key) || [],
      activeLoad: loadByNgo.get(key) || 0,
      stats: {
        completedDonations: received.donations,
        itemsReceived: received.items,
        peopleReached: dist.people,
        itemsDistributed: dist.distributed,
      },
    });
  });
}

export const listPublicNgos = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 9, maxLimit: 30 });
  const filter = { status: NGO_STATUS.VERIFIED };

  if (req.query.city) filter['location.city'] = new RegExp(`^${escapeRegex(req.query.city)}$`, 'i');
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ orgName: rx }, { description: rx }, { 'location.city': rx }, { focusAreas: rx }];
  }
  if (req.query.category) {
    const ngoIds = await NgoRequirement.distinct('ngo', { status: 'active', category: req.query.category });
    const startsWith = new RegExp(`^${escapeRegex(req.query.category)}`, 'i');
    const ngoIdsLoose = await NgoRequirement.distinct('ngo', { status: 'active', category: startsWith });
    filter._id = { $in: [...new Set([...ngoIds.map(String), ...ngoIdsLoose.map(String)])] };
  }

  const [ngos, total] = await Promise.all([
    Ngo.find(filter).sort({ verifiedAt: -1, createdAt: 1 }).skip(skip).limit(limit),
    Ngo.countDocuments(filter),
  ]);
  const cards = await buildNgoCards(ngos);
  return ok(res, { ngos: cards }, { meta: buildMeta(total, page, limit) });
});

export const getPublicNgo = asyncHandler(async (req, res) => {
  const ngo = await Ngo.findOne({ slug: req.params.slug, status: NGO_STATUS.VERIFIED });
  if (!ngo) throw ApiError.notFound('This NGO profile is not available.');
  const [card] = await buildNgoCards([ngo]);
  return ok(res, { ngo: card });
});

export const getPublicSettings = asyncHandler(async (_req, res) => {
  const settings = await loadPublicSettings();
  return ok(res, { settings });
});

export const getPublicCategories = asyncHandler(async (_req, res) => {
  const categories = await getActiveCategories();
  return ok(res, { categories: categories.map((c) => ({ name: c.name, slug: c.slug, description: c.description })) });
});
