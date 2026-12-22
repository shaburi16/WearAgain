import mongoose from 'mongoose';
import { DONATION_STATUS_LIST, DONATION_STATUS, TRACKING_STAGES } from '../config/constants.js';

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: DONATION_STATUS_LIST, required: true },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byRole: { type: String, default: 'system' },
    note: { type: String, default: '', maxlength: 1000 },
  },
  { _id: false },
);

const pickupAddressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: 'Home', maxlength: 40 },
    line1: { type: String, required: true, trim: true, maxlength: 200 },
    line2: { type: String, trim: true, maxlength: 200, default: '' },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
    lat: { type: Number },
    lng: { type: Number },
  },
  { _id: false },
);

const donationSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, index: true },
    donor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ClothingItem' }],
    totalQuantity: { type: Number, default: 0, min: 0 },
    itemCount: { type: Number, default: 0, min: 0 },
    pickupAddress: { type: pickupAddressSchema, required: true },
    preferredPickupDate: { type: Date, required: true },
    preferredPickupSlot: { type: String, default: '' },
    instructions: { type: String, default: '', maxlength: 1000 },
    status: { type: String, enum: DONATION_STATUS_LIST, default: DONATION_STATUS.DRAFT, index: true },
    statusHistory: { type: [statusHistorySchema], default: [] },
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', default: null, index: true },
    activeMatch: { type: mongoose.Schema.Types.ObjectId, ref: 'DonationMatch', default: null },
    flagged: {
      isFlagged: { type: Boolean, default: false },
      reason: { type: String, default: '' },
      flaggedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      flaggedAt: { type: Date },
    },
    adminNotes: { type: String, default: '', maxlength: 2000 },
    rejectionReason: { type: String, default: '' },
    cancellation: {
      reason: { type: String, default: '' },
      by: { type: String, default: '' },
      at: { type: Date },
    },
    submittedAt: { type: Date },
    matchedAt: { type: Date },
    pickupScheduledAt: { type: Date },
    pickedUpAt: { type: Date },
    deliveredAt: { type: Date },
    completedAt: { type: Date },
    isDemo: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.__v;
        delete ret.id;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

donationSchema.index({ donor: 1, status: 1, createdAt: -1 });
donationSchema.index({ ngo: 1, status: 1, createdAt: -1 });
donationSchema.index({ createdAt: -1 });

/** Stage index in the happy-path lifecycle, or -1 for terminal/off-flow states. */
donationSchema.virtual('stageIndex').get(function stageIndex() {
  return TRACKING_STAGES.indexOf(this.status);
});

export const Donation = mongoose.model('Donation', donationSchema);
export default Donation;
