import mongoose from 'mongoose';

const historySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byRole: { type: String, default: 'system' },
    note: { type: String, default: '', maxlength: 600 },
  },
  { _id: false },
);

const pickupSchema = new mongoose.Schema(
  {
    donation: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', required: true, index: true },
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
    donor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scheduledDate: { type: Date, required: true },
    slot: { type: String, required: true },
    addressSnapshot: {
      label: String,
      line1: String,
      line2: String,
      city: String,
      state: String,
      pincode: String,
    },
    contactName: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    instructions: { type: String, default: '' },
    status: { type: String, enum: ['scheduled', 'rescheduled', 'completed', 'missed', 'cancelled'], default: 'scheduled', index: true },
    rescheduleCount: { type: Number, default: 0 },
    completedAt: { type: Date },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    collectedQuantity: { type: Number },
    notes: { type: String, default: '' },
    history: { type: [historySchema], default: [] },
    isDemo: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  },
);

pickupSchema.index({ ngo: 1, status: 1, scheduledDate: 1 });
pickupSchema.index({ scheduledDate: 1, status: 1 });

export const Pickup = mongoose.model('Pickup', pickupSchema);
export default Pickup;
