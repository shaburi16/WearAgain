import { Router } from 'express';
import * as pub from '../controllers/public.controller.js';
import { validate } from '../middleware/validate.js';
import { ngoListQuerySchema } from '../validators/misc.validators.js';

const router = Router();

router.get('/stats', pub.getPublicStats);
router.get('/ngos', validate(ngoListQuerySchema), pub.listPublicNgos);
router.get('/ngos/:slug', pub.getPublicNgo);
router.get('/settings', pub.getPublicSettings);
router.get('/categories', pub.getPublicCategories);

export default router;
