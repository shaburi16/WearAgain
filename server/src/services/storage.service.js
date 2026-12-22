import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env, isCloudinaryConfigured } from '../config/env.js';
import { extForMime, IMAGE_MIME, DOC_MIME } from '../middleware/upload.js';
import { ApiError } from '../utils/errors.js';

let cloudinaryReady = false;
function ensureCloudinary() {
  if (!isCloudinaryConfigured()) return false;
  if (!cloudinaryReady) {
    cloudinary.config({
      cloud_name: env.cloudinary.cloudName,
      api_key: env.cloudinary.apiKey,
      api_secret: env.cloudinary.apiSecret,
      secure: true,
    });
    cloudinaryReady = true;
  }
  return true;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * Store a public image. Uses Cloudinary when configured, otherwise local disk
 * under server/uploads/public (served at /uploads). If Cloudinary fails at runtime
 * we fall back to local disk so donations are never blocked by a storage outage.
 */
export async function storeImage(buffer, { mimeType, folder = 'donations', originalName = '' } = {}) {
  const ext = extForMime(mimeType, IMAGE_MIME);
  if (ensureCloudinary()) {
    try {
      const result = await uploadToCloudinary(buffer, {
        folder: `wearagain/${folder}`,
        resourceType: 'image',
        transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto:good', fetch_format: 'auto' }],
      });
      return { url: result.secure_url, publicId: result.public_id, storage: 'cloudinary', mimeType, size: buffer.length };
    } catch (err) {
      console.error('[storage] Cloudinary upload failed, falling back to local storage:', err.message);
    }
  }

  const safeFolder = String(folder).replace(/[^a-z0-9_-]/gi, '');
  const dir = path.join(env.uploadDir, safeFolder);
  ensureDir(dir);
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  await fsp.writeFile(path.join(dir, fileName), buffer);
  return {
    url: `${env.publicUploadPath}/${safeFolder}/${fileName}`,
    publicId: `local:${safeFolder}/${fileName}`,
    storage: 'local',
    mimeType,
    size: buffer.length,
    originalName,
  };
}

export async function deleteImage({ publicId, storage }) {
  if (!publicId) return;
  try {
    if (storage === 'cloudinary' && ensureCloudinary()) {
      await cloudinary.uploader.destroy(publicId);
      return;
    }
    if (publicId.startsWith('local:')) {
      const rel = publicId.slice('local:'.length);
      const abs = path.resolve(env.uploadDir, rel);
      if (abs.startsWith(path.resolve(env.uploadDir))) await fsp.rm(abs, { force: true });
    }
  } catch (err) {
    console.warn('[storage] Failed to delete image:', err.message);
  }
}

function uploadToCloudinary(buffer, { folder, resourceType = 'image', type = 'upload', transformation }) {
  return new Promise((resolve, reject) => {
    const options = { folder, resource_type: resourceType, type, overwrite: true };
    if (transformation) options.transformation = transformation;
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) return reject(error);
      return resolve(result);
    });
    stream.end(buffer);
  });
}

/**
 * Store a private NGO verification document. These files are never publicly served:
 * local files live outside the static uploads directory and are only streamed through
 * an admin-authorized route; Cloudinary files use `type: authenticated`.
 */
export async function storePrivateDocument(buffer, { mimeType, originalName = '' }) {
  const ext = extForMime(mimeType, DOC_MIME);
  if (ensureCloudinary()) {
    try {
      const isPdf = mimeType === 'application/pdf';
      const result = await uploadToCloudinary(buffer, {
        folder: 'wearagain/private/ngo-documents',
        resourceType: isPdf ? 'raw' : 'image',
        type: 'authenticated',
      });
      return { storage: 'cloudinary', publicId: result.public_id, filePath: '', format: ext, resourceType: isPdf ? 'raw' : 'image' };
    } catch (err) {
      console.error('[storage] Cloudinary private upload failed, falling back to local private storage:', err.message);
    }
  }

  ensureDir(env.privateStorageDir);
  const fileName = `${crypto.randomUUID()}.${ext}`;
  await fsp.writeFile(path.join(env.privateStorageDir, fileName), buffer);
  return { storage: 'local', publicId: '', filePath: fileName, format: ext };
}

/** Resolve a private document into something the admin controller can stream or redirect to. */
export function resolvePrivateDocument(doc) {
  if (doc.storage === 'cloudinary' && ensureCloudinary()) {
    const ext = path.extname(doc.fileName || '').replace('.', '') || undefined;
    const resourceType = doc.mimeType === 'application/pdf' ? 'raw' : 'image';
    const url = cloudinary.utils.private_download_url(doc.publicId, ext, {
      resource_type: resourceType,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
      attachment: false,
    });
    return { type: 'redirect', url };
  }
  const base = path.resolve(env.privateStorageDir);
  const abs = path.resolve(base, doc.filePath || '');
  if (!abs.startsWith(base) || !doc.filePath || !fs.existsSync(abs)) {
    throw ApiError.notFound('The document file could not be found.');
  }
  return { type: 'file', absolutePath: abs };
}

export async function deletePrivateDocument(doc) {
  try {
    if (doc.storage === 'cloudinary' && doc.publicId && ensureCloudinary()) {
      const resourceType = doc.mimeType === 'application/pdf' ? 'raw' : 'image';
      await cloudinary.uploader.destroy(doc.publicId, { type: 'authenticated', resource_type: resourceType, invalidate: true });
    } else if (doc.filePath) {
      const abs = path.resolve(env.privateStorageDir, doc.filePath);
      if (abs.startsWith(path.resolve(env.privateStorageDir))) await fsp.rm(abs, { force: true });
    }
  } catch (err) {
    console.warn('[storage] Failed to delete private document:', err.message);
  }
}
