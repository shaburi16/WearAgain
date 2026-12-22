import mongoose from 'mongoose';

const breakdownSchema = new mongoose.Schema(
  {
    criterion: { type: String, required: true },
    label: { type: String, required: true },
    weight: { type: Number, required: true },
    earned: { type: Number, required: true },
    reason: { type: String, default: '' },
  },
  { _id: false },
);

const matchSchema = new mongoose.Schema(
  {
    donation: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', required: true, index: true },
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    band: { type: String, enum: ['excellent', 'good', 'fair', 'low'], default: 'fair' },
    breakdown: { type: [breakdownSchema], default: [] },
    reasons: { type: [String], default: [] },
    requirements: [{ type: mongoose.Schema.Types.ObjectId, ref: 'NgoRequirement' }],
    method: { type: String, default: 'rule-based-v1' },
    status: {
      type: String,
      enum: ['recommended', 'awaiting_acceptance', 'info_requested', 'accepted', 'rejected', 'overridden', 'expired', 'withdrawn'],
      default: 'recommended',
      index: true,
    },
    assignedBy: { type: String, enum: ['system', 'admin', 'none'], default: 'none' },
    assignedByUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    overrideNote: { type: String, default: '', maxlength: 1000 },
    rejectionReason: { type: String, default: '', maxlength: 1000 },
    rejectedAt: { type: Date },
    infoRequest: {
      message: { type: String, default: '' },
      requestedAt: { type: Date },
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      response: { type: String, default: '' },
      respondedAt: { type: Date },
    },
    acceptedAt: { type: Date },
    snapshot: {
      ngoName: String,
      ngoCity: String,
      requiredSummary: String,
    },
  },
  { timestamps: true },
);

matchSchema.index({ donation: 1, ngo: 1 });

matchSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export const DonationMatch = mongoose.model('DonationMatch', matchSchema);
export default DonationMatch;
