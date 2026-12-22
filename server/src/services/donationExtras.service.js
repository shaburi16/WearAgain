import { Pickup } from '../models/Pickup.js';
import { Delivery } from '../models/Delivery.js';
import { DonationMatch } from '../models/DonationMatch.js';
import { DistributionRecord } from '../models/DistributionRecord.js';
import { buildTimeline } from './donation.service.js';
import { serializePickup, serializeDelivery, serializeMatch, serializeDistribution } from '../utils/serializers.js';

/**
 * Load the related records for a donation detail view (tracking timeline, pickup,
 * delivery, full match history and optional distribution records).
 */
export async function getDonationExtras(donation, { includeMatches = true, includeDistribution = false } = {}) {
  const [pickup, delivery, matches, distributions] = await Promise.all([
    Pickup.findOne({ donation: donation._id }).sort({ createdAt: -1 }),
    Delivery.findOne({ donation: donation._id }).sort({ createdAt: -1 }),
    includeMatches
      ? DonationMatch.find({ donation: donation._id })
          .populate('ngo', 'orgName slug location address phone email')
          .sort({ createdAt: -1 })
      : Promise.resolve([]),
    includeDistribution ? DistributionRecord.find({ donation: donation._id }).sort({ distributionDate: -1 }) : Promise.resolve([]),
  ]);

  return {
    timeline: buildTimeline(donation, { pickup, delivery }),
    pickup: serializePickup(pickup),
    delivery: serializeDelivery(delivery),
    matches: matches.map((m) => serializeMatch(m)),
    distributions: distributions.map((d) => serializeDistribution(d)),
  };
}

/** Populators used consistently across donation endpoints. */
export const DONATION_POPULATE = [
  { path: 'items' },
  { path: 'ngo', select: 'orgName slug location address phone email status' },
  { path: 'activeMatch', populate: { path: 'ngo', select: 'orgName slug location address phone email' } },
];

export const DONATION_POPULATE_WITH_DONOR = [
  ...DONATION_POPULATE,
  { path: 'donor', select: 'name email phone createdAt avatar' },
];
