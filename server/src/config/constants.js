export const ROLES = Object.freeze({ DONOR: 'donor', NGO: 'ngo', ADMIN: 'admin' });

export const DONATION_STATUS = Object.freeze({
  DRAFT: 'draft',
  SUBMITTED: 'submitted',
  UNDER_REVIEW: 'under_review',
  MATCHED: 'matched',
  PICKUP_SCHEDULED: 'pickup_scheduled',
  PICKED_UP: 'picked_up',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  COMPLETED: 'completed',
  REJECTED: 'rejected',
  CANCELLED: 'cancelled',
});

export const DONATION_STATUS_LIST = Object.values(DONATION_STATUS);

export const DONATION_STATUS_LABELS = Object.freeze({
  draft: 'Draft',
  submitted: 'Submitted',
  under_review: 'Under Review',
  matched: 'Matched',
  pickup_scheduled: 'Pickup Scheduled',
  picked_up: 'Picked Up',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
});

/** Ordered lifecycle stages used by the tracking timeline. */
export const TRACKING_STAGES = Object.freeze([
  DONATION_STATUS.SUBMITTED,
  DONATION_STATUS.MATCHED,
  DONATION_STATUS.PICKUP_SCHEDULED,
  DONATION_STATUS.PICKED_UP,
  DONATION_STATUS.IN_TRANSIT,
  DONATION_STATUS.DELIVERED,
  DONATION_STATUS.COMPLETED,
]);

export const ACTIVE_DONATION_STATUSES = Object.freeze([
  DONATION_STATUS.SUBMITTED,
  DONATION_STATUS.UNDER_REVIEW,
  DONATION_STATUS.MATCHED,
  DONATION_STATUS.PICKUP_SCHEDULED,
  DONATION_STATUS.PICKED_UP,
  DONATION_STATUS.IN_TRANSIT,
  DONATION_STATUS.DELIVERED,
]);

/** Donation statuses that occupy an NGO's capacity. */
export const NGO_LOAD_STATUSES = Object.freeze([
  DONATION_STATUS.MATCHED,
  DONATION_STATUS.PICKUP_SCHEDULED,
  DONATION_STATUS.PICKED_UP,
  DONATION_STATUS.IN_TRANSIT,
  DONATION_STATUS.DELIVERED,
]);

export const SUCCESS_STATUSES = Object.freeze([DONATION_STATUS.COMPLETED, DONATION_STATUS.DELIVERED]);

export const CONDITIONS = Object.freeze(['Brand New', 'Like New', 'Gently Used', 'Needs Review']);

export const CONDITION_DESCRIPTIONS = Object.freeze({
  'Brand New': 'Unused, with or without tags',
  'Like New': 'Worn once or twice, no visible flaws',
  'Gently Used': 'Normal signs of wear, fully functional',
  'Needs Review': 'Minor flaws — NGO will inspect before distributing',
});

export const DEFAULT_CATEGORIES = Object.freeze([
  { name: "Men's Clothing", slug: 'mens-clothing', description: 'Shirts, t-shirts, trousers, denim, ethnic wear and more.', active: true },
  { name: "Women's Clothing", slug: 'womens-clothing', description: 'Kurtas, sarees, dresses, tops, trousers and more.', active: true },
  { name: "Children's Clothing", slug: 'childrens-clothing', description: 'Everyday wear and school uniforms for ages 0–15.', active: true },
  { name: 'Winter Wear', slug: 'winter-wear', description: 'Jackets, sweaters, shawls, blankets, caps and gloves.', active: true },
  { name: 'Footwear', slug: 'footwear', description: 'Shoes, sandals, sneakers and boots in wearable condition.', active: true },
  { name: 'Accessories', slug: 'accessories', description: 'Bags, belts, scarves, hats, socks and jewellery.', active: true },
  { name: 'Other', slug: 'other', description: 'Anything that does not fit the categories above.', active: true },
]);

export const SIZE_OPTIONS = Object.freeze({
  apparel: ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  kids: ['0–2Y', '2–5Y', '5–8Y', '8–12Y', '12–15Y'],
  footwear: ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12'],
  other: ['One Size', 'Small', 'Medium', 'Large', 'Mixed'],
  any: 'Any',
});

export const SIZE_HINTS = Object.freeze({
  "Men's Clothing": SIZE_OPTIONS.apparel,
  "Women's Clothing": SIZE_OPTIONS.apparel,
  "Children's Clothing": SIZE_OPTIONS.kids,
  'Winter Wear': [...SIZE_OPTIONS.kids, ...SIZE_OPTIONS.apparel],
  Footwear: SIZE_OPTIONS.footwear,
  Accessories: ['One Size', 'S', 'M', 'L', 'XL', 'Mixed'],
  Other: SIZE_OPTIONS.other,
});

export const PICKUP_SLOTS = Object.freeze([
  '10:00 AM – 1:00 PM',
  '1:00 PM – 4:00 PM',
  '4:00 PM – 7:00 PM',
]);

export const URGENCY_LEVELS = Object.freeze(['low', 'medium', 'high', 'critical']);

export const NGO_STATUS = Object.freeze({
  PENDING: 'pending',
  VERIFIED: 'verified',
  REJECTED: 'rejected',
  SUSPENDED: 'suspended',
});

export const REG_TYPES = Object.freeze(['Trust', 'Society', 'Section 8 Company', 'NGO', 'Other']);
export const DOC_TYPES = Object.freeze([
  'registration_certificate',
  'pan_card',
  '80g_certificate',
  'address_proof',
  'bank_proof',
  'other',
]);

export const SUPPORTED_CITIES = Object.freeze([
  { city: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567 },
  { city: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  { city: 'Nagpur', state: 'Maharashtra', lat: 21.1458, lng: 79.0882 },
  { city: 'Nashik', state: 'Maharashtra', lat: 19.9975, lng: 73.7898 },
  { city: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209 },
  { city: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946 },
  { city: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867 },
  { city: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { city: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  { city: 'Ahmedabad', state: 'Gujarat', lat: 23.0225, lng: 72.5714 },
  { city: 'Surat', state: 'Gujarat', lat: 21.1702, lng: 72.8311 },
  { city: 'Jaipur', state: 'Rajasthan', lat: 26.9124, lng: 75.7873 },
  { city: 'Lucknow', state: 'Uttar Pradesh', lat: 26.8467, lng: 80.9462 },
  { city: 'Indore', state: 'Madhya Pradesh', lat: 22.7196, lng: 75.8577 },
  { city: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  { city: 'Chandigarh', state: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
]);

export function findCity(city, state) {
  if (!city) return null;
  const c = String(city).trim().toLowerCase();
  return (
    SUPPORTED_CITIES.find(
      (entry) => entry.city.toLowerCase() === c && (!state || entry.state.toLowerCase() === String(state).trim().toLowerCase()),
    ) || null
  );
}

/**
 * Transparent, rule-based matching configuration.
 * Every weight is shown to donors/admins in the match breakdown.
 */
export const MATCHING = Object.freeze({
  version: 'rule-based-v1',
  weights: Object.freeze({
    category: 30,
    typeSpecificity: 10,
    size: 8,
    condition: 7,
    need: 15,
    capacity: 10,
    location: 20,
  }),
  bands: Object.freeze([
    { key: 'excellent', label: 'Excellent match', min: 75 },
    { key: 'good', label: 'Good match', min: 55 },
    { key: 'fair', label: 'Fair match', min: 35 },
    { key: 'low', label: 'Low match', min: 0 },
  ]),
  maxRecommendations: 5,
});

export const DEFAULT_SETTINGS = Object.freeze({
  key: 'platform',
  platformName: 'WearAgain',
  tagline: 'Give your clothes a second life.',
  supportEmail: 'hello@wearagain.app',
  supportPhone: '+91 20 4000 1234',
  address: '2nd Floor, Seam House, FC Road, Pune, Maharashtra 411004',
  socials: {
    instagram: 'https://instagram.com/wearagain',
    linkedin: 'https://linkedin.com/company/wearagain',
    x: 'https://x.com/wearagain',
  },
  donation: {
    maxItemsPerDonation: 15,
    maxImagesPerItem: 4,
    autoMatchThreshold: 55,
    minRecommendationScore: 25,
    minPickupLeadDays: 1,
    maxPickupLeadDays: 30,
  },
  notifications: {
    emailOnMatch: true,
    emailOnPickup: true,
    emailOnStatusChange: true,
    broadcastEnabled: true,
  },
  policies: {
    donationGuidelines:
      'Only donate clean, dry and wearable clothing. Wash items before pickup, check pockets, and clearly mark any item that needs review. NGOs inspect every item before distribution and may redirect unsuitable items to textile recycling partners.',
    privacyPolicy:
      'WearAgain collects only the information needed to arrange pickups and connect donations with verified NGOs. Your phone number and address are shared with an NGO only after a donation is matched to it. You can request changes to your data from Profile Settings.',
    termsOfService:
      'WearAgain is a coordination platform. Donations are voluntary gifts made to verified NGOs, who are responsible for their fair distribution and for reporting distribution records. Abuse, false information or misuse of the platform may result in account suspension.',
  },
  categories: DEFAULT_CATEGORIES,
});

export const NOTIFICATION_TYPES = Object.freeze({
  DONATION_SUBMITTED: 'donation_submitted',
  NGO_MATCHED: 'ngo_matched',
  PICKUP_CONFIRMED: 'pickup_confirmed',
  PICKUP_RESCHEDULED: 'pickup_rescheduled',
  PICKUP_UPDATED: 'pickup_updated',
  DELIVERY_UPDATE: 'delivery_update',
  DONATION_COMPLETED: 'donation_completed',
  DONATION_REJECTED: 'donation_rejected',
  DONATION_CANCELLED: 'donation_cancelled',
  INFO_REQUESTED: 'info_requested',
  INFO_RESPONSE: 'info_response',
  NGO_VERIFICATION: 'ngo_verification',
  BROADCAST: 'broadcast',
  ACCOUNT: 'account',
  FEEDBACK: 'feedback',
});
