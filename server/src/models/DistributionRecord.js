import mongoose from 'mongoose';

const distributedItemSchema = new mongoose.Schema(
  {
    category: { type: String, required: true, trim: true },
    type: { type: String, trim: true, default: '' },
    size: { type: String, trim: true, default: '' },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const distributionSchema = new mongoose.Schema(
  {
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
    donation: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', default: null },
    items: { type: [distributedItemSchema], default: [] },
    totalQuantity: { type: Number, required: true, min: 1 },
    distributionDate: { type: Date, required: true },
    beneficiaryGroup: { type: String, required: true, trim: true, maxlength: 160 },
    beneficiaryCount: { type: Number, min: 0, default: 0 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    notes: { type: String, default: '', maxlength: 1000 },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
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

distributionSchema.index({ ngo: 1, distributionDate: -1 });

export const DistributionRecord = mongoose.model('DistributionRecord', distributionSchema);
export default DistributionRecord;
