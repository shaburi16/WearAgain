import { Router } from 'express';
import { z } from 'zod';

import * as users from '../controllers/users.controller.js';
import * as notifications from '../controllers/notifications.controller.js';
import * as feedback from '../controllers/feedback.controller.js';
import * as uploads from '../controllers/uploads.controller.js';

import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAvatarImage, uploadSingleImage } from '../middleware/upload.js';
import { updateProfileSchema, updateAddressesSchema, notificationIdParams, feedbackCreateSchema } from '../validators/misc.validators.js';
import { paginationFields } from '../validators/common.js';

/* ------------------------------ /api/users ------------------------------ */
export const usersRouter = Router();
usersRouter.use(requireAuth);
usersRouter.get('/me', users.getProfile);
usersRouter.patch('/me', validate(updateProfileSchema), users.updateProfile);
usersRouter.put('/me/addresses', validate(updateAddressesSchema), users.updateAddresses);
usersRouter.post('/me/avatar', uploadAvatarImage, users.uploadAvatar);

/* --------------------------- /api/notifications ------------------------- */
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
const notificationListQuery = {
  query: z.object({
    ...paginationFields,
    unread: z.enum(['true', 'false']).optional(),
    type: z.string().trim().max(40).optional(),
  }),
};
notificationsRouter.get('/', validate(notificationListQuery), notifications.listNotifications);
notificationsRouter.get('/unread-count', notifications.unreadCount);
notificationsRouter.patch('/read-all', notifications.markAllRead);
notificationsRouter.patch('/:id/read', validate(notificationIdParams), notifications.markRead);
notificationsRouter.delete('/:id', validate(notificationIdParams), notifications.deleteNotification);

/* ----------------------------- /api/feedback ---------------------------- */
export const feedbackRouter = Router();
feedbackRouter.use(requireAuth);
feedbackRouter.post('/', validate(feedbackCreateSchema), feedback.createFeedback);
feedbackRouter.get('/me', validate({ query: z.object({ ...paginationFields }) }), feedback.listMyFeedback);

/* ------------------------------ /api/uploads ---------------------------- */
export const uploadsRouter = Router();
uploadsRouter.post('/image', requireAuth, uploadSingleImage, uploads.uploadImage);
