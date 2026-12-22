import mongoose from 'mongoose';

const ngoDocumentSchema = new mongoose.Schema(
  {
    ngo: { type: mongoose.Schema.Types.ObjectId, ref: 'Ngo', required: true, index: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, default: 'other' },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    storage: { type: String, enum: ['local', 'cloudinary'], default: 'local' },
    // For local storage this is a relative path inside server/storage/private. Never publicly served.
    filePath: { type: String, default: '' },
    // For cloudinary this is an authenticated asset public id.
    publicId: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
    reviewNote: { type: String, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { timestamps: true },
);

ngoDocumentSchema.set('toJSON', {
  transform(_doc, ret) {
    // Never expose storage internals to clients.
    delete ret.filePath;
    delete ret.publicId;
    delete ret.__v;
    return ret;
  },
});

export const NgoDocument = mongoose.model('NgoDocument', ngoDocumentSchema);
export default NgoDocument;
