import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './env.js';

let memoryServer = null;

/**
 * Connects to MongoDB.
 *  - Production/staging: requires MONGODB_URI.
 *  - Development without MONGODB_URI: boots an embedded MongoDB binary
 *    (mongodb-memory-server) persisted to server/.data/mongodb so the app is
 *    runnable out of the box. Set MONGODB_URI to use a real MongoDB deployment.
 */
export async function connectDB({ quiet = false } = {}) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  let uri = env.mongoUri;

  if (!uri) {
    if (env.isProd) {
      throw new Error('MONGODB_URI is required in production.');
    }
    uri = await startEmbeddedMongo(quiet);
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000,
    autoIndex: !env.isProd,
  });

  if (!quiet) {
    const mode = env.mongoUri ? 'MONGODB_URI' : 'embedded MongoDB (dev fallback)';
    console.log(`[db] connected using ${mode}`);
  }
  return mongoose.connection;
}

async function startEmbeddedMongo(quiet) {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const baseOpts = {
    instance: { storageEngine: 'wiredTiger' },
  };

  if (env.localMongoPersist) {
    try {
      fs.mkdirSync(env.localMongoPath, { recursive: true });
      // A stale lock file from an unclean shutdown prevents mongod from starting.
      const lockFile = path.join(env.localMongoPath, 'mongod.lock');
      if (fs.existsSync(lockFile)) fs.rmSync(lockFile, { force: true });
      memoryServer = await MongoMemoryServer.create({
        ...baseOpts,
        instance: { ...baseOpts.instance, dbPath: env.localMongoPath, dbName: 'wearagain' },
      });
      if (!quiet) console.log(`[db] embedded MongoDB data persisted at ${env.localMongoPath}`);
      return memoryServer.getUri('wearagain');
    } catch (err) {
      if (!quiet) console.warn(`[db] persistent embedded MongoDB unavailable (${err.message}); using in-memory storage instead.`);
      try {
        if (memoryServer) await memoryServer.stop().catch(() => {});
      } catch {
        /* ignore */
      }
      memoryServer = null;
    }
  }

  try {
    memoryServer = await MongoMemoryServer.create({ instance: { storageEngine: 'wiredTiger', dbName: 'wearagain' } });
  } catch (err) {
    // Some sandboxes cannot run wiredTiger — fall back to ephemeral storage.
    memoryServer = await MongoMemoryServer.create({ instance: { dbName: 'wearagain' } });
  }
  if (!quiet) console.warn('[db] using ephemeral in-memory MongoDB — data is lost when the server stops. Set MONGODB_URI for persistence.');
  return memoryServer.getUri('wearagain');
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop().catch(() => {});
    memoryServer = null;
  }
}
