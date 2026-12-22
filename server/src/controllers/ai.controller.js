import { asyncHandler, ok } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';
import { serializeScan } from '../utils/serializers.js';
import { storeImage } from '../services/storage.service.js';
import { scanClothingImage, aiStatus } from '../services/ai/scanner.js';
import { handleChat, getConversation } from '../services/ai/chatbot.js';

/** POST /api/ai/scan-image — multipart "image". Stores the image and runs the scanner. */
export const scanImage = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.validation([{ field: 'image', message: 'Choose a clothing photo to scan.' }]);

  const stored = await storeImage(req.file.buffer, {
    mimeType: req.file.mimetype,
    folder: 'scans',
    originalName: req.file.originalname,
  });

  const scan = await scanClothingImage({
    buffer: req.file.buffer,
    mimeType: req.file.mimetype,
    originalName: req.file.originalname,
    imageUrl: stored.url,
    user: req.user,
  });

  const payload = {
    image: { url: stored.url, publicId: stored.publicId, storage: stored.storage },
    scan: serializeScan(scan),
  };

  if (scan.status === 'failed') {
    return ok(res, payload, { message: 'AI analysis failed — your photo is saved, please fill in the details manually.' });
  }
  if (scan.isDemo) {
    return ok(res, payload, {
      message: 'Demo scan complete (Gemini not configured). These are filename-based guesses — please review every field.',
    });
  }
  return ok(res, payload, { message: 'Scan complete. Review and edit the suggestions before saving.' });
});

/** POST /api/ai/chat — public (optional auth). */
export const chat = asyncHandler(async (req, res) => {
  const { message, sessionId, pageContext } = req.body;
  const result = await handleChat({ message, sessionId, user: req.user, pageContext });
  return ok(res, result);
});

/** GET /api/ai/chat/:sessionId — restore a conversation. */
export const chatHistory = asyncHandler(async (req, res) => {
  const conversation = await getConversation(req.params.sessionId, req.user);
  return ok(res, {
    sessionId: conversation.sessionId,
    title: conversation.title,
    provider: conversation.provider,
    isDemo: conversation.isDemo,
    messages: conversation.messages.map((m) => ({ role: m.role, content: m.content, at: m.at, provider: m.provider || '' })),
  });
});

/** GET /api/ai/status — tells the UI whether real Gemini is active or demo mode. */
export const getStatus = asyncHandler(async (_req, res) => {
  const status = aiStatus();
  return ok(res, {
    provider: status.provider,
    demo: status.demo,
    model: status.model,
    geminiConfigured: status.geminiConfigured,
    label: status.label,
  });
});
