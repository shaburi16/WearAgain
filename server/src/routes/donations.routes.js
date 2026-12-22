import { Router } from 'express';
import * as donations from '../controllers/donation.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';
import {
  createDonationSchema,
  updateDraftSchema,
  donationIdParams,
  listDonationsQuery,
  infoResponseSchema,
  cancelDonationSchema,
} from '../validators/donation.validators.js';

const router = Router();

// Everything here is donor-only. NGOs and admins are rejected by requireRole.
router.use(requireAuth, requireRole(ROLES.DONOR));

router.post('/', validate(createDonationSchema), donations.createDonation);
router.get('/summary', donations.getDonorOverview);
router.get('/', validate(listDonationsQuery), donations.listMyDonations);
router.get('/:id', validate(donationIdParams), donations.getMyDonation);
router.patch('/:id', validate(updateDraftSchema), donations.updateDraft);
router.delete('/:id', validate(donationIdParams), donations.deleteDraft);
router.post('/:id/submit', validate(donationIdParams), donations.submitDraft);
router.post('/:id/cancel', validate(cancelDonationSchema), donations.cancelMyDonation);
router.get('/:id/matches', validate(donationIdParams), donations.getDonationMatches);
router.post('/:id/refresh-matches', validate(donationIdParams), donations.refreshDonationMatches);
router.post('/:id/info-response', validate(infoResponseSchema), donations.respondToInfoRequest);

export default router;
