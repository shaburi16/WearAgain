import { Router } from 'express';
import * as ai from '../controllers/ai.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { aiLimiter, chatLimiter } from '../middleware/rateLimit.js';
import { optionalAuth } from '../middleware/auth.js';
import { uploadSingleImage } from '../middleware/upload.js';
import { chatSchema } from '../validators/misc.validators.js';

const router = Router();

router.get('/status', ai.getStatus);
router.post('/scan-image', requireAuth, aiLimiter, uploadSingleImage, ai.scanImage);
router.post('/chat', chatLimiter, optionalAuth, validate(chatSchema), ai.chat);
router.get('/chat/:sessionId', optionalAuth, ai.chatHistory);

export default router;
