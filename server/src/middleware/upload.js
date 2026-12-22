import multer from 'multer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/errors.js';

export const IMAGE_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const DOC_MIME = {
  ...IMAGE_MIME,
  'application/pdf': 'pdf',
};

export function extForMime(mimeType, table = IMAGE_MIME) {
  return table[mimeType] || 'bin';
}

function makeUploader(allowedMimes, maxSizeMb, fieldLabel) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSizeMb * 1024 * 1024, files: 6, fields: 60 },
    fileFilter(_req, file, cb) {
      if (!allowedMimes[file.mimetype]) {
        return cb(ApiError.badRequest(`${fieldLabel} must be one of: ${Object.keys(allowedMimes).join(', ')}.`, 'INVALID_FILE_TYPE'));
      }
      return cb(null, true);
    },
  });
}

const imageUploader = makeUploader(IMAGE_MIME, env.maxImageSizeMb, 'Image');
const docUploader = makeUploader(DOC_MIME, env.maxDocSizeMb, 'Document');

export const uploadSingleImage = imageUploader.single('image');
export const uploadAvatarImage = imageUploader.single('avatar');
export const uploadNgoDocuments = docUploader.array('documents', 4);
