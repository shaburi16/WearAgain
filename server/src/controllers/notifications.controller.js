import { Notification } from '../models/Notification.js';
import { asyncHandler, ok, buildMeta, parsePagination } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';

function serializeNotification(n) {
  return {
    id: String(n._id),
    type: n.type,
    title: n.title,
    message: n.message,
    link: n.link || '',
    meta: n.meta || {},
    readAt: n.readAt || null,
    isRead: Boolean(n.readAt),
    createdAt: n.createdAt,
  };
}

/** GET /api/notifications */
export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 12, maxLimit: 50 });
  const filter = { user: req.user._id };
  if (req.query.unread === 'true') filter.readAt = null;
  if (req.query.type) filter.type = req.query.type;

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, readAt: null }),
  ]);

  return ok(res, { notifications: items.map(serializeNotification), unreadCount }, { meta: buildMeta(total, page, limit) });
});

/** GET /api/notifications/unread-count */
export const unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ user: req.user._id, readAt: null });
  return ok(res, { unreadCount: count });
});

/** PATCH /api/notifications/read-all */
export const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany({ user: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  return ok(res, { updated: result.modifiedCount || 0 }, { message: 'All notifications marked as read.' });
});

/** PATCH /api/notifications/:id/read */
export const markRead = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: { readAt: new Date() } },
    { new: true },
  );
  if (!n) throw ApiError.notFound('Notification not found.');
  return ok(res, { notification: serializeNotification(n) });
});

/** DELETE /api/notifications/:id */
export const deleteNotification = asyncHandler(async (req, res) => {
  const n = await Notification.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!n) throw ApiError.notFound('Notification not found.');
  return ok(res, null, { message: 'Notification removed.' });
});
