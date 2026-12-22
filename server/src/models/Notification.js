import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    // null for broadcast records that admins can review
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    type: { type: String, default: 'system' },
    title: { type: String, required: true, maxlength: 140 },
    message: { type: String, required: true, maxlength: 1000 },
    link: { type: String, default: '' },
    readAt: { type: Date, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    isBroadcast: { type: Boolean, default: false },
    audience: { type: String, default: '' }, // all | donors | ngos | verified_ngos
    sentBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    recipientCount: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, readAt: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
