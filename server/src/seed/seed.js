/**
 * WearAgain seed entry point.
 *
 *  - `seedIfEmpty()`   → used by server.js on dev boot: seeds the demo dataset only when the DB has no users.
 *  - `runSeed()`       → used by `npm run seed` (idempotent) and `npm run seed -- --reset` (wipes everything first).
 *
 * Demo data is always flagged `isDemo: true`. The administrator account is handled separately:
 * it is created from ADMIN_EMAIL / ADMIN_PASSWORD when provided, otherwise (local development only)
 * a clearly-labelled demo admin is created.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { DEMO_CREDENTIALS } from './demoContent.js';
import { seedDemoData, wipeAllData } from './demoSeed.js';

/** Create the first administrator if none exists. */
export async function ensureAdmin({ allowDemoFallback = !env.isProd } = {}) {
  const existing = await User.findOne({ role: ROLES.ADMIN });
  if (existing) return existing;

  let { email, password, name } = env.admin;
  let isDemo = false;

  if (!email || !password) {
    if (!allowDemoFallback) {
      throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (or run `npm run create-admin`) to create the first administrator.');
    }
    email = DEMO_CREDENTIALS.admin.email;
    password = DEMO_CREDENTIALS.admin.password;
    name = DEMO_CREDENTIALS.admin.name;
    isDemo = true;
  }

  if (String(password).length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const taken = await User.findOne({ email: String(email).toLowerCase() });
  if (taken) {
    throw new Error(`The email ${email} is already registered (role: ${taken.role}). An admin cannot be created with it.`);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await User.create({ name: name || 'Platform Admin', email, passwordHash, role: ROLES.ADMIN, isActive: true, isDemo });
  return admin;
}

function printSummary(summary, admin) {
  const creds = DEMO_CREDENTIALS;
  console.log('');
  console.log('  Demo dataset ready (every record is flagged isDemo: true):');
  console.log(`    Donors: ${summary.donors} · NGOs: ${summary.ngos} · Donations: ${summary.donations} · Distribution records: ${summary.distributions} · AI scans: ${summary.scans}`);
  console.log('');
  console.log('  Sign in with:');
  if (admin.isDemo) console.log(`    Admin  →  ${creds.admin.email}  /  ${creds.admin.password}   (demo admin)`);
  else console.log(`    Admin  →  ${admin.email}  (password from ADMIN_PASSWORD)`);
  console.log(`    Donor  →  ${creds.donor.email}  /  ${creds.donor.password}`);
  console.log(`    NGO    →  ${creds.ngo.email}  /  ${creds.ngo.password}   (Seva Sansar Foundation · verified)`);
  console.log(`    (other demo donors use ${creds.donor.password}; other demo NGO owners use ${creds.ngo.password})`);
  console.log('');
}

/** Seed demo data only when the database has no users yet. Returns the summary, or null when skipped. */
export async function seedIfEmpty({ quiet = false } = {}) {
  const users = await User.countDocuments({});
  if (users > 0) return null;

  const admin = await ensureAdmin({ allowDemoFallback: !env.isProd });
  const summary = await seedDemoData(admin);

  // Store the sign-in of the demo admin name in updatedBy etc. (already wired through seedDemoData).
  if (!quiet) {
    // Print the credentials only in the CLI path so server boot logs stay tidy.
  }
  return { summary, admin };
}

/** CLI flow: seed if empty, or wipe + re-seed with `reset: true`. */
export async function runSeed({ reset = false } = {}) {
  if (reset) {
    await wipeAllData();
    console.log('[seed] All collections cleared.');
  } else {
    const users = await User.countDocuments({});
    if (users > 0) {
      console.log('[seed] Database already contains data — nothing was changed.');
      console.log('[seed] Run `npm run seed -- --reset` to wipe all data and load a fresh demo dataset.');
      return { skipped: true };
    }
  }

  const admin = await ensureAdmin({ allowDemoFallback: !env.isProd });
  const summary = await seedDemoData(admin);
  printSummary(summary, admin);
  return { skipped: false, summary };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const reset = process.argv.includes('--reset');
  connectDB()
    .then(() => runSeed({ reset }))
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error('[seed] failed:', err);
      await disconnectDB().catch(() => {});
      process.exit(1);
    });
}
