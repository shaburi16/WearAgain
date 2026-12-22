import mongoose from 'mongoose';

const itemImageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    storage: { type: String, default: 'local' },
  },
  { _id: false },
);

const clothingItemSchema = new mongoose.Schema(
  {
    donation: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    category: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    size: { type: String, required: true, trim: true, maxlength: 30 },
    quantity: { type: Number, required: true, min: 1, max: 500 },
    condition: { type: String, required: true },
    color: { type: String, trim: true, maxlength: 40, default: '' },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    images: { type: [itemImageSchema], default: [] },
    aiScan: {
      scanId: { type: mongoose.Schema.Types.ObjectId, ref: 'AiScan' },
      provider: { type: String, default: '' }, // 'gemini' | 'demo' | 'manual'
      category: { type: String, default: '' },
      type: { type: String, default: '' },
      color: { type: String, default: '' },
      condition: { type: String, default: '' },
      confidence: { type: Number, default: 0 },
      details: { type: [String], default: [] },
      applied: { type: Boolean, default: false },
    },
    donorConfirmed: { type: Boolean, default: true },
  },
  { timestamps: true },
);

clothingItemSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  },
});

export const ClothingItem = mongoose.model('ClothingItem', clothingItemSchema);
export default ClothingItem;
