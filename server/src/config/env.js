import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(serverRoot, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

let jwtSecret = process.env.JWT_SECRET || '';
if (!jwtSecret) {
  if (isProd) {
    throw new Error('JWT_SECRET is required in production. Copy server/.env.example to server/.env and set a strong secret.');
  }
  jwtSecret = 'wearagain-dev-only-secret-do-not-use-in-production';
  if (!isTest) console.warn('[config] JWT_SECRET not set — using an insecure development fallback.');
}

const aiProviderPref = (process.env.AI_PROVIDER || 'auto').toLowerCase();

export const env = {
  nodeEnv,
  isProd,
  isTest,
  isDev: !isProd && !isTest,
  port: Number(process.env.PORT || 5000),
  serverRoot,
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  mongoUri: process.env.MONGODB_URI || '',
  // When no MONGODB_URI is set (and not in production) the server boots an embedded
  // MongoDB (mongodb-memory-server). If LOCAL_MONGO_PATH is set, data is persisted on disk.
  embeddedMongo: !isProd && (process.env.USE_EMBEDDED_DB === 'true' || !process.env.MONGODB_URI),
  localMongoPath: process.env.LOCAL_MONGO_PATH || path.join(serverRoot, '.data', 'mongodb'),
  localMongoPersist: process.env.PERSIST_EMBEDDED_DB !== 'false',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: 'wearagain_token',
  uploadDir: path.join(serverRoot, 'uploads', 'public'),
  privateStorageDir: path.join(serverRoot, 'storage', 'private'),
  publicUploadPath: '/uploads',
  maxImageSizeMb: Number(process.env.MAX_IMAGE_SIZE_MB || 8),
  maxDocSizeMb: Number(process.env.MAX_DOC_SIZE_MB || 8),
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS || 30000),
  },
  aiProviderPref, // 'auto' | 'gemini' | 'demo'
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'WearAgain <no-reply@wearagain.app>',
  },
  admin: {
    email: process.env.ADMIN_EMAIL || '',
    password: process.env.ADMIN_PASSWORD || '',
    name: process.env.ADMIN_NAME || 'Platform Admin',
  },
  autoSeed: process.env.AUTO_SEED !== 'false',
};

/** Which AI backend is actually active right now. */
export function getActiveAiProvider() {
  if (env.aiProviderPref === 'demo') return 'demo';
  if (env.gemini.apiKey) return 'gemini';
  // 'auto' without a key, or 'gemini' requested without a key -> honest fallback
  return 'demo';
}

export function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  return Boolean(cloudName && apiKey && apiSecret);
}

export function isSmtpConfigured() {
  return Boolean(env.smtp.host && env.smtp.user);
}
