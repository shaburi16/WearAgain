import { AdminLog } from '../models/AdminLog.js';

/** Record a sensitive administrative action. Never throws. */
export async function logAdminAction(req, { action, entityType = '', entityId = '', description = '', metadata = {} }) {
  try {
    await AdminLog.create({
      admin: req.user._id,
      adminName: req.user.name,
      action,
      entityType,
      entityId: String(entityId || ''),
      description,
      metadata,
      ip: req.ip || '',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
    });
  } catch (err) {
    console.error('[audit] failed to write admin activity log:', err.message);
  }
}
