import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../config/constants.js';

import * as overview from '../controllers/admin/overview.controller.js';
import * as users from '../controllers/admin/users.controller.js';
import * as ngos from '../controllers/admin/ngos.controller.js';
import * as donations from '../controllers/admin/donations.controller.js';
import * as pickups from '../controllers/admin/pickups.controller.js';
import * as reports from '../controllers/admin/reports.controller.js';
import * as platform from '../controllers/admin/platform.controller.js';

import {
  adminListsQuery,
  idParams,
  docParams,
  updateUserStatusSchema,
  rejectNgoSchema,
  suspendNgoSchema,
  updateDonationStatusSchema,
  flagDonationSchema,
  assignNgoSchema,
  adminReschedulePickupSchema,
  adminDeliveryUpdateSchema,
  broadcastSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  settingsUpdateSchema,
  reportQuery,
  reviewNgoDocumentSchema,
  adminLogsQuery,
  feedbackListQuery,
  adminPickupsQuery,
} from '../validators/admin.validators.js';
import { feedbackUpdateSchema } from '../validators/misc.validators.js';
import { paginationFields } from '../validators/common.js';
import { z } from 'zod';

const router = Router();

// Admin-only: donors and NGOs are blocked at the middleware layer.
router.use(requireAuth, requireRole(ROLES.ADMIN));

const broadcastsQuery = { query: z.object({ ...paginationFields }) };

router.get('/overview', overview.getOverview);

/* Users */
router.get('/users', validate(adminListsQuery), users.listUsers);
router.get('/users/:id', validate(idParams), users.getUserDetail);
router.patch('/users/:id/status', validate(updateUserStatusSchema), users.updateUserStatus);

/* NGOs & verification */
router.get('/ngos', validate(adminListsQuery), ngos.listNgos);
router.get('/ngos/:id', validate(idParams), ngos.getNgoDetail);
router.get('/ngos/:id/documents/:docId', validate(docParams), ngos.getNgoDocument);
router.patch('/ngos/:id/documents/:docId', validate(reviewNgoDocumentSchema), ngos.reviewNgoDocument);
router.post('/ngos/:id/approve', validate(idParams), ngos.approveNgo);
router.post('/ngos/:id/reject', validate(rejectNgoSchema), ngos.rejectNgo);
router.post('/ngos/:id/suspend', validate(suspendNgoSchema), ngos.suspendNgo);
router.post('/ngos/:id/reactivate', validate(idParams), ngos.reactivateNgo);

/* Donations & matching */
router.get('/matching', reports.getMatchingOverview);
router.get('/donations', validate(adminListsQuery), donations.listDonations);
router.get('/donations/:id', validate(idParams), donations.getDonationDetail);
router.patch('/donations/:id/flag', validate(flagDonationSchema), donations.flagDonation);
router.patch('/donations/:id/status', validate(updateDonationStatusSchema), donations.updateDonationStatus);
router.post('/donations/:id/assign', validate(assignNgoSchema), donations.assignNgo);
router.post('/donations/:id/rematch', validate(idParams), donations.rematchDonation);

/* Pickups & deliveries */
router.get('/pickups', validate(adminPickupsQuery), pickups.listPickups);
router.patch('/pickups/:id/reschedule', validate(adminReschedulePickupSchema), pickups.reschedulePickup);
router.get('/deliveries', validate(adminPickupsQuery), pickups.listDeliveries);
router.patch('/deliveries/:id', validate(adminDeliveryUpdateSchema), pickups.updateDelivery);

/* Categories & settings */
router.get('/categories', platform.listCategoriesAdmin);
router.post('/categories', validate(categoryCreateSchema), platform.createCategory);
router.patch('/categories/:slug', validate(categoryUpdateSchema), platform.updateCategory);
router.delete('/categories/:slug', platform.deleteCategory);
router.get('/settings', platform.getAdminSettings);
router.patch('/settings', validate(settingsUpdateSchema), platform.updateAdminSettings);

/* Broadcasts & feedback */
router.get('/notifications', validate(broadcastsQuery), platform.listBroadcasts);
router.post('/notifications/broadcast', validate(broadcastSchema), platform.sendBroadcast);
router.get('/feedback', validate(feedbackListQuery), platform.listFeedback);
router.patch('/feedback/:id', validate(feedbackUpdateSchema), platform.updateFeedback);

/* AI activity, reports, audit log */
router.get('/ai-activity', reports.getAiActivity);
router.get('/reports', validate(reportQuery), reports.getReport);
router.get('/report-types', reports.getReportTypes);
router.get('/logs', validate(adminLogsQuery), reports.listLogs);

export default router;
