import { Router } from 'express';
import * as ngo from '../controllers/ngo.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, requireVerifiedNgo } from '../middleware/auth.js';
import { uploadNgoDocuments } from '../middleware/upload.js';
import { ROLES } from '../config/constants.js';
import {
  createRequirementSchema,
  updateRequirementSchema,
  ngoDonationIdParams,
  ngoRecordIdParams,
  deliveryIdParams,
  acceptDonationSchema,
  rejectDonationSchema,
  requestInfoSchema,
  reschedulePickupSchema,
  completePickupSchema,
  deliverSchema,
  createDistributionSchema,
  updateDistributionSchema,
  ngoListQuery,
  ngoPickupsQuery,
  updateNgoProfileSchema,
} from '../validators/ngo.validators.js';
import { paginationFields } from '../validators/common.js';
import { z } from 'zod';

const router = Router();

// Every /api/ngo route requires an NGO account.
router.use(requireAuth, requireRole(ROLES.NGO));

/* ---- Available while pending / rejected / suspended (profile + notifications) ---- */

const distributionListQuery = {
  query: z.object({ ...paginationFields }),
};

router.get('/profile', ngo.getNgoProfile);
router.patch('/profile', validate(updateNgoProfileSchema), ngo.updateNgoProfile);
router.post('/profile/documents', uploadNgoDocuments, ngo.uploadNgoDocuments);

/* ---- Operational routes require an admin-verified NGO ---- */

router.use(requireVerifiedNgo);

router.get('/overview', ngo.getOverview);
router.get('/analytics', ngo.getAnalytics);

router.get('/donations', validate(ngoListQuery), ngo.listNgoDonations);
router.get('/donations/:id', validate(ngoDonationIdParams), ngo.getNgoDonation);
router.post('/donations/:id/accept', validate(acceptDonationSchema), ngo.acceptDonation);
router.post('/donations/:id/reject', validate(rejectDonationSchema), ngo.rejectDonation);
router.post('/donations/:id/request-info', validate(requestInfoSchema), ngo.requestInfo);
router.post('/donations/:id/complete', validate(ngoDonationIdParams), ngo.completeDonation);

router.get('/requirements', ngo.listRequirements);
router.post('/requirements', validate(createRequirementSchema), ngo.createRequirement);
router.patch('/requirements/:id', validate(updateRequirementSchema), ngo.updateRequirement);
router.delete('/requirements/:id', validate(ngoRecordIdParams), ngo.deleteRequirement);

router.get('/pickups', validate(ngoPickupsQuery), ngo.listPickups);
router.patch('/pickups/:id/reschedule', validate(reschedulePickupSchema), ngo.reschedulePickup);
router.post('/pickups/:id/complete', validate(completePickupSchema), ngo.completePickup);

router.post('/deliveries/:id/dispatch', validate(deliveryIdParams), ngo.dispatchDelivery);
router.post('/deliveries/:id/deliver', validate(deliverSchema), ngo.deliverDelivery);

router.get('/distributions', validate(distributionListQuery), ngo.listDistributions);
router.post('/distributions', validate(createDistributionSchema), ngo.createDistribution);
router.patch('/distributions/:id', validate(updateDistributionSchema), ngo.updateDistribution);
router.delete('/distributions/:id', validate(ngoRecordIdParams), ngo.deleteDistribution);

export default router;
