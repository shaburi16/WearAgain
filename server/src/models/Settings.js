import mongoose from 'mongoose';
import { DEFAULT_SETTINGS } from '../config/constants.js';

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, trim: true },
    description: { type: String, default: '', maxlength: 300 },
    active: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false },
);

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'platform' },
    platformName: { type: String, default: DEFAULT_SETTINGS.platformName },
    tagline: { type: String, default: DEFAULT_SETTINGS.tagline },
    supportEmail: { type: String, default: DEFAULT_SETTINGS.supportEmail },
    supportPhone: { type: String, default: DEFAULT_SETTINGS.supportPhone },
    address: { type: String, default: DEFAULT_SETTINGS.address },
    socials: {
      instagram: { type: String, default: DEFAULT_SETTINGS.socials.instagram },
      linkedin: { type: String, default: DEFAULT_SETTINGS.socials.linkedin },
      x: { type: String, default: DEFAULT_SETTINGS.socials.x },
    },
    donation: {
      maxItemsPerDonation: { type: Number, default: DEFAULT_SETTINGS.donation.maxItemsPerDonation },
      maxImagesPerItem: { type: Number, default: DEFAULT_SETTINGS.donation.maxImagesPerItem },
      autoMatchThreshold: { type: Number, default: DEFAULT_SETTINGS.donation.autoMatchThreshold },
      minRecommendationScore: { type: Number, default: DEFAULT_SETTINGS.donation.minRecommendationScore },
      minPickupLeadDays: { type: Number, default: DEFAULT_SETTINGS.donation.minPickupLeadDays },
      maxPickupLeadDays: { type: Number, default: DEFAULT_SETTINGS.donation.maxPickupLeadDays },
    },
    notifications: {
      emailOnMatch: { type: Boolean, default: true },
      emailOnPickup: { type: Boolean, default: true },
      emailOnStatusChange: { type: Boolean, default: true },
      broadcastEnabled: { type: Boolean, default: true },
    },
    policies: {
      donationGuidelines: { type: String, default: DEFAULT_SETTINGS.policies.donationGuidelines },
      privacyPolicy: { type: String, default: DEFAULT_SETTINGS.policies.privacyPolicy },
      termsOfService: { type: String, default: DEFAULT_SETTINGS.policies.termsOfService },
    },
    categories: { type: [categorySchema], default: () => DEFAULT_SETTINGS.categories.map((c) => ({ ...c, isDefault: true })) },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, minimize: false },
);

export const Settings = mongoose.model('Settings', settingsSchema);
export default Settings;
