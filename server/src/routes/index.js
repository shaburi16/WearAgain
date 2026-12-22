import { Router } from 'express';
import authRoutes from './auth.routes.js';
import publicRoutes from './public.routes.js';
import donationRoutes from './donations.routes.js';
import aiRoutes from './ai.routes.js';
import ngoRoutes from './ngo.routes.js';
import adminRoutes from './admin.routes.js';
import { usersRouter, notificationsRouter, feedbackRouter, uploadsRouter } from './misc.routes.js';

const router = Router();

router.get('/health', (_req, res) => res.json({ ok: true, service: 'wearagain-api', time: new Date().toISOString() }));

router.use('/auth', authRoutes);
router.use('/public', publicRoutes);
router.use('/donations', donationRoutes);
router.use('/ai', aiRoutes);
router.use('/ngo', ngoRoutes);
router.use('/admin', adminRoutes);
router.use('/users', usersRouter);
router.use('/notifications', notificationsRouter);
router.use('/feedback', feedbackRouter);
router.use('/uploads', uploadsRouter);

export default router;
