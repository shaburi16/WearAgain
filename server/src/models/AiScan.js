import mongoose from 'mongoose';

const aiScanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scanType: { type: String, default: 'clothing' },
    provider: { type: String, enum: ['gemini', 'demo'], required: true },
    model: { type: String, default: '' },
    status: { type: String, enum: ['success', 'failed'], default: 'success', index: true },
    isDemo: { type: Boolean, default: false },
    imageUrl: { type: String, default: '' },
    imageMeta: {
      mimeType: String,
      size: Number,
      originalName: String,
    },
    result: {
      category: { type: String, default: '' },
      type: { type: String, default: '' },
      color: { type: String, default: '' },
      condition: { type: String, default: '' },
      confidence: { type: Number, default: 0 },
      details: { type: [String], default: [] },
      suggestedTitle: { type: String, default: '' },
    },
    error: { type: String, default: '' },
    durationMs: { type: Number, default: 0 },
  },
  { timestamps: true },
);

aiScanSchema.index({ createdAt: -1 });

export const AiScan = mongoose.model('AiScan', aiScanSchema);
export default AiScan;
