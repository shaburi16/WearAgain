import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { ROLES } from '../config/constants.js';
import { env } from '../config/env.js';
import { sendEmail } from './email.service.js';

export function appLink(pathname = '') {
  return `${env.clientUrl}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}

/**
 * Create an in-app notification and optionally send an email (respecting the
 * user's email preference). Never throws — notifications must not break the
 * primary business transaction.
 */
export async function notifyUser(userId, { type, title, message, link = '', meta = {}, email = null }) {
  try {
    if (!userId) return null;
    const notification = await Notification.create({ user: userId, type, title, message, link, meta });
    if (email) {
      const user = await User.findById(userId).select('email name preferences isActive');
      if (user && user.isActive && user.preferences?.emailNotifications !== false) {
        await sendEmail({ to: user.email, subject: email.subject || title, text: email.text || message, html: email.html });
      }
    }
    return notification;
  } catch (err) {
    console.error('[notify] failed to notify user:', err.message);
    return null;
  }
}

export async function notifyAdmins({ type, title, message, link = '', meta = {}, email = null }) {
  try {
    const admins = await User.find({ role: ROLES.ADMIN, isActive: true }).select('_id');
    await Promise.all(admins.map((admin) => notifyUser(admin._id, { type, title, message, link, meta, email })));
  } catch (err) {
    console.error('[notify] failed to notify admins:', err.message);
  }
}

export async function notifyNgoOwner(ngo, payload) {
  if (!ngo?.user) return;
  const link = payload.link || '/ngo';
  return notifyUser(ngo.user, { ...payload, link });
}
