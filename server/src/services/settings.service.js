import { Settings } from '../models/Settings.js';
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS, MATCHING } from '../config/constants.js';
import { ApiError } from '../utils/errors.js';

let cache = null;

function defaults() {
  return {
    key: 'platform',
    ...DEFAULT_SETTINGS,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c, isDefault: true })),
  };
}

/** Load (and lazily create) the singleton platform settings document. Cached per process. */
export async function getSettings() {
  if (cache) return cache;
  let doc = await Settings.findOne({ key: 'platform' });
  if (!doc) {
    try {
      doc = await Settings.create(defaults());
    } catch (err) {
      // Concurrent creation — re-read the winner.
      doc = await Settings.findOne({ key: 'platform' });
      if (!doc) throw err;
    }
  }
  cache = doc;
  return doc;
}

export function invalidateSettings() {
  cache = null;
}

/** Active clothing categories, in admin-defined order. */
export async function getActiveCategories() {
  const settings = await getSettings();
  return settings.categories.filter((c) => c.active);
}

export async function getActiveCategoryNames() {
  return (await getActiveCategories()).map((c) => c.name);
}

export async function assertActiveCategory(name) {
  const names = await getActiveCategoryNames();
  if (!names.includes(name)) {
    throw ApiError.validation([{ field: 'category', message: `"${name}" is not an active clothing category.` }]);
  }
  return name;
}

/** The subset of settings that is safe to expose publicly. */
export async function getPublicSettings() {
  const s = await getSettings();
  return {
    platformName: s.platformName,
    tagline: s.tagline,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    address: s.address,
    socials: s.socials,
    donation: {
      maxItemsPerDonation: s.donation.maxItemsPerDonation,
      maxImagesPerItem: s.donation.maxImagesPerItem,
      minPickupLeadDays: s.donation.minPickupLeadDays,
      maxPickupLeadDays: s.donation.maxPickupLeadDays,
    },
    policies: s.policies,
    // Transparent rule-based matching parameters (not AI) — published so the public site can explain the process honestly.
    matching: {
      type: 'rule-based',
      version: MATCHING.version,
      weights: MATCHING.weights,
      autoMatchThreshold: s.donation.autoMatchThreshold,
      minRecommendationScore: s.donation.minRecommendationScore,
    },
    categories: s.categories.filter((c) => c.active).map((c) => ({ name: c.name, slug: c.slug, description: c.description })),
  };
}
