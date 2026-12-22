import mongoose from 'mongoose';
import { NGO_STATUS } from '../config/constants.js';

const ngoSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    orgName: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, unique: true, lowercase: true, index: true },
    regNumber: { type: String, required: true, trim: true, maxlength: 60 },
    regType: { type: String, trim: true, default: 'Trust' },
    contactPerson: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    website: { type: String, trim: true, default: '' },
    foundedYear: { type: Number },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    address: {
      line1: { type: String, required: true, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, maxlength: 200, default: '' },
      city: { type: String, required: true, trim: true },
      state: { type: String, trim: true, default: '' },
      pincode: { type: String, trim: true, default: '' },
    },
    location: {
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      lat: { type: Number },
      lng: { type: Number },
    },
    focusAreas: { type: [String], default: [] },
    serviceAreas: { type: [String], default: [] },
    operatingDays: { type: [String], default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
    status: { type: String, enum: Object.values(NGO_STATUS), default: NGO_STATUS.PENDING, index: true },
    statusReason: { type: String, default: '' },
    verifiedAt: { type: Date },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    capacity: {
      maxOpenDonations: { type: Number, default: 8, min: 1, max: 100 },
    },
    acceptingDonations: { type: Boolean, default: true },
    documents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'NgoDocument' }],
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
  },
);

ngoSchema.index({ orgName: 'text', description: 'text', 'location.city': 'text' });

export const Ngo = mongoose.model('Ngo', ngoSchema);
export default Ngo;
