import mongoose from 'mongoose';
import { URGENCY_LEVELS } from '../config/constants.js';

const requirementSchema = new mongoose.Schema(
  {
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
    category: { type: String, required: true, trim: true },
    itemType: { type: String, trim: true, maxlength: 100, default: '' },
    sizes: { type: [String], default: [] },
    quantityNeeded: { type: Number, required: true, min: 1, max: 100000 },
    quantityFulfilled: { type: Number, default: 0, min: 0 },
    urgency: { type: String, enum: URGENCY_LEVELS, default: 'medium' },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    status: { type: String, enum: ['active', 'fulfilled', 'paused'], default: 'active', index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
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

requirementSchema.virtual('quantityRemaining').get(function remaining() {
  return Math.max(0, (this.quantityNeeded || 0) - (this.quantityFulfilled || 0));
});

requirementSchema.virtual('progressPercent').get(function progress() {
  if (!this.quantityNeeded) return 0;
  return Math.min(100, Math.round((this.quantityFulfilled / this.quantityNeeded) * 100));
});

export const NgoRequirement = mongoose.model('NgoRequirement', requirementSchema);
export default NgoRequirement;
