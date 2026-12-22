import { asyncHandler, ok } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';
import { storeImage } from '../services/storage.service.js';

/** POST /api/uploads/image — multipart field "image". Returns a stored image reference. */
export const uploadImage = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.validation([{ field: 'image', message: 'Choose an image to upload.' }]);
  const stored = await storeImage(req.file.buffer, {
    mimeType: req.file.mimetype,
    folder: 'donations',
    originalName: req.file.originalname,
  });
  return ok(res, { image: { url: stored.url, publicId: stored.publicId, storage: stored.storage } }, { message: 'Image uploaded.' });
});
