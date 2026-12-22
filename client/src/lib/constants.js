/** Client-side mirrors of the server enums (kept in sync with server/src/config/constants.js). */

export const DONATION_STATUS = {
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
};

export const STATUS_LABELS = {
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
};

export const ACTIVE_STATUSES = ['submitted', 'under_review', 'matched', 'pickup_scheduled', 'picked_up', 'in_transit', 'delivered'];

export const SUCCESS_STATUSES = ['delivered', 'completed'];

export const NGO_STATUS_LABELS = {
  pending: 'Pending verification',
  verified: 'Verified',
  rejected: 'Needs attention',
  suspended: 'Suspended',
};

export const CONDITIONS = ['Brand New', 'Like New', 'Gently Used', 'Needs Review'];

export const CONDITION_HINTS = {
  'Brand New': 'Unused, with or without tags',
  'Like New': 'Worn once or twice, no visible flaws',
  'Gently Used': 'Normal signs of wear, fully functional',
  'Needs Review': 'Minor flaws — the NGO will inspect before distributing',
};

export const SIZE_OPTIONS = {
  "Men's Clothing": ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  "Women's Clothing": ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  "Children's Clothing": ['0–2Y', '2–5Y', '5–8Y', '8–12Y', '12–15Y'],
  'Winter Wear': ['0–2Y', '2–5Y', '5–8Y', '8–12Y', '12–15Y', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Free Size'],
  Footwear: ['UK 3', 'UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11', 'UK 12'],
  Accessories: ['One Size', 'S', 'M', 'L', 'XL', 'Mixed'],
  Other: ['One Size', 'Small', 'Medium', 'Large', 'Mixed'],
};

export const PICKUP_SLOTS = ['10:00 AM – 1:00 PM', '1:00 PM – 4:00 PM', '4:00 PM – 7:00 PM'];

export const URGENCY_LEVELS = [
  { value: 'critical', label: 'Critical', hint: 'Needed immediately' },
  { value: 'high', label: 'High', hint: 'Needed this week' },
  { value: 'medium', label: 'Medium', hint: 'Needed this month' },
  { value: 'low', label: 'Low', hint: 'Ongoing collection' },
];

export const URGENCY_LABELS = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

export const REG_TYPES = ['Trust', 'Society', 'Section 8 Company', 'NGO', 'Other'];

export const DOC_TYPE_OPTIONS = [
  { value: 'registration_certificate', label: 'Registration certificate' },
  { value: 'pan_card', label: 'PAN card of the organisation' },
  { value: '80g_certificate', label: '80G tax exemption certificate' },
  { value: 'address_proof', label: 'Address proof of registered office' },
  { value: 'bank_proof', label: 'Bank proof / cancelled cheque' },
  { value: 'other', label: 'Other supporting document' },
];

export const FOCUS_AREA_OPTIONS = [
  'Clothing access',
  'Family welfare',
  'Children education',
  'Women empowerment',
  'Disaster relief',
  'Winter relief',
  'Rural development',
  'Urban slum welfare',
  'Elderly care',
  'Livelihood support',
];

export const OPERATING_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const CITIES = [
  { city: 'Pune', state: 'Maharashtra' },
  { city: 'Mumbai', state: 'Maharashtra' },
  { city: 'Nagpur', state: 'Maharashtra' },
  { city: 'Nashik', state: 'Maharashtra' },
  { city: 'Delhi', state: 'Delhi' },
  { city: 'Bengaluru', state: 'Karnataka' },
  { city: 'Hyderabad', state: 'Telangana' },
  { city: 'Chennai', state: 'Tamil Nadu' },
  { city: 'Surat', state: 'Gujarat' },
];

export const MATCH_CRITERIA_LABELS = {
  category: 'Clothing category',
  typeSpecificity: 'Item type match',
  size: 'Size match',
  condition: 'Condition',
  need: 'Need & urgency',
  capacity: 'Remaining capacity',
  location: 'Location',
};

export const MATCH_CRITERIA_ORDER = ['category', 'typeSpecificity', 'size', 'condition', 'need', 'capacity', 'location'];

export const DEFAULT_MATCHING_WEIGHTS = {
  category: 30,
  typeSpecificity: 10,
  size: 8,
  condition: 7,
  need: 15,
  capacity: 10,
  location: 20,
};

export const STATUS_TABS_DONOR = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'draft', label: 'Drafts' },
  { key: 'history', label: 'Completed & closed' },
];

export const TRACKING_STAGE_LABELS = {
  submitted: 'Submitted',
  matched: 'Matched with NGO',
  pickup_scheduled: 'Pickup scheduled',
  picked_up: 'Picked up',
  in_transit: 'In transit',
  delivered: 'Delivered',
  completed: 'Completed',
};
