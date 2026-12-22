import { Feedback } from '../models/Feedback.js';
import { asyncHandler, ok, created, buildMeta, parsePagination } from '../utils/response.js';
import { serializeUserBrief } from '../utils/serializers.js';
import { notifyAdmins } from '../services/notification.service.js';
import { NOTIFICATION_TYPES } from '../config/constants.js';

export function serializeFeedback(f) {
  const user = f.user && (f.user.name || f.user.email) ? f.user : null;
  return {
    id: String(f._id),
    role: f.role,
    subject: f.subject,
    category: f.category,
    message: f.message,
    status: f.status,
    adminResponse: f.adminResponse?.message
      ? { message: f.adminResponse.message, respondedAt: f.adminResponse.respondedAt || null }
      : null,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    isDemo: Boolean(f.isDemo),
    ...(user ? { user: serializeUserBrief(user) } : {}),
  };
}

/** POST /api/feedback */
export const createFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.create({
    user: req.user._id,
    role: req.user.role,
    subject: req.body.subject,
    category: req.body.category,
    message: req.body.message,
  });

  await notifyAdmins({
    type: NOTIFICATION_TYPES.FEEDBACK,
    title: `New ${req.body.category} message from ${req.user.name}`,
    message: `${req.body.subject} — ${req.body.message.slice(0, 200)}`,
    link: '/admin/feedback',
    meta: { feedbackId: String(feedback._id) },
  });

  return created(res, { feedback: serializeFeedback(feedback) }, { message: 'Message sent. Our team will get back to you by email.' });
});

/** GET /api/feedback/me */
export const listMyFeedback = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 6, maxLimit: 30 });
  const [items, total] = await Promise.all([
    Feedback.find({ user: req.user._id }).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Feedback.countDocuments({ user: req.user._id }),
  ]);
  return ok(res, { feedback: items.map(serializeFeedback) }, { meta: buildMeta(total, page, limit) });
});
