import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, default: 'donor' },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    category: { type: String, enum: ['support', 'bug', 'feedback', 'complaint'], default: 'support' },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    status: { type: String, enum: ['open', 'in_review', 'resolved', 'closed'], default: 'open', index: true },
    adminResponse: {
      message: { type: String, default: '', maxlength: 2000 },
      respondedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      respondedAt: { type: Date },
    },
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

export const Feedback = mongoose.model('Feedback', feedbackSchema);
export default Feedback;
