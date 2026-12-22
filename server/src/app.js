import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import apiRouter from './routes/index.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import { apiLimiter } from './middleware/rateLimit.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: [env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    }),
  );
  app.use(compression());
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  fs.mkdirSync(env.uploadDir, { recursive: true });
  fs.mkdirSync(env.privateStorageDir, { recursive: true });

  // Public item / avatar images (NGO verification documents are NEVER served from here).
  app.use(
    env.publicUploadPath,
    express.static(env.uploadDir, {
      maxAge: env.isProd ? '7d' : 0,
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  app.use('/api', apiLimiter, apiRouter);

  // In production, serve the built React client from the same origin when it exists.
  if (env.isProd) {
    const clientDist = path.resolve(env.serverRoot, '../client/dist');
    if (fs.existsSync(path.join(clientDist, 'index.html'))) {
      app.use(express.static(clientDist, { maxAge: '1h', index: false }));
      app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => {
        res.sendFile(path.join(clientDist, 'index.html'));
      });
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
