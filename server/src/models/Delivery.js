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

const deliverySchema = new mongoose.Schema(
  {
    donation: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', required: true, index: true },
    pickup: { type: mongoose.Schema.Types.ObjectId, ref: 'Pickup' },
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
    status: { type: String, enum: ['pending', 'in_transit', 'delivered', 'issue'], default: 'pending', index: true },
    dispatchedAt: { type: Date },
    deliveredAt: { type: Date },
    receivedBy: { type: String, default: '' },
    receivedQuantity: { type: Number },
    notes: { type: String, default: '' },
    issue: { type: String, default: '' },
    history: { type: [historySchema], default: [] },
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

export const Delivery = mongoose.model('Delivery', deliverySchema);
export default Delivery;
