import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { seedIfEmpty } from './seed/seed.js';
import { aiStatus } from './services/ai/gemini.client.js';
import { isCloudinaryConfigured, isSmtpConfigured } from './config/env.js';

async function main() {
  await connectDB();

  if (!env.isProd && env.autoSeed) {
    try {
      const seeded = await seedIfEmpty();
      if (seeded) console.log('[seed] demo dataset created for local development (marked isDemo: true).');
    } catch (err) {
      console.error('[seed] automatic demo seeding skipped:', err.message);
    }
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    const ai = aiStatus();
    console.log('');
    console.log(`  WearAgain API  →  http://localhost:${env.port}/api`);
    console.log(`  Client origin  →  ${env.clientUrl}`);
    console.log(`  Environment    →  ${env.nodeEnv}`);
    console.log(`  AI provider    →  ${ai.label}${ai.demo ? ' (demo mode — set GEMINI_API_KEY for live Gemini)' : ''}`);
    console.log(`  Image storage  →  ${isCloudinaryConfigured() ? 'Cloudinary' : 'local disk (server/uploads/public)'}`);
    console.log(`  Email          →  ${isSmtpConfigured() ? 'SMTP configured' : 'dev outbox (no SMTP configured)'}`);
    console.log('');
  });

  const shutdown = async (signal) => {
    console.log(`\n[server] ${signal} received — shutting down…`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[server] failed to start:', err);
  process.exit(1);
});
