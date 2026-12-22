/**
 * Create (or promote) the WearAgain administrator account.
 *
 * Admins can never be created through the public API. Use this CLI instead:
 *
 *   npm run create-admin
 *     → uses ADMIN_EMAIL, ADMIN_PASSWORD (and optional ADMIN_NAME) from server/.env
 *
 *   npm run create-admin -- --email admin@example.com --password "StrongPass!23" --name "Ananya Rao"
 *   npm run create-admin -- --promote existing@example.com      (promote an existing account to admin)
 *
 * The password must be at least 8 characters long.
 */
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';

function readFlag(name) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx !== -1 && process.argv[idx + 1] && !process.argv[idx + 1].startsWith('--')) return process.argv[idx + 1];
  const pref = process.argv.find((a) => a.startsWith(`--${name}=`));
  return pref ? pref.slice(name.length + 3) : '';
}

async function main() {
  await connectDB({ quiet: true });

  const promoteEmail = readFlag('promote');
  if (promoteEmail) {
    const user = await User.findOne({ email: promoteEmail.toLowerCase().trim() });
    if (!user) throw new Error(`No account exists with the email ${promoteEmail}.`);
    if (user.role === ROLES.ADMIN) {
      console.log(`[create-admin] ${user.email} is already an administrator.`);
      return;
    }
    user.role = ROLES.ADMIN;
    user.isActive = true;
    user.isDemo = false;
    await user.save();
    console.log(`[create-admin] Promoted ${user.email} to administrator.`);
    return;
  }

  const email = (readFlag('email') || env.admin.email || '').toLowerCase().trim();
  const password = readFlag('password') || env.admin.password || '';
  const name = readFlag('name') || env.admin.name || 'Platform Admin';

  if (!email || !password) {
    throw new Error('Provide an email and password: set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env, or pass --email and --password.');
  }
  if (password.length < 8) throw new Error('The admin password must be at least 8 characters long.');

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role === ROLES.ADMIN) {
      console.log(`[create-admin] An administrator with the email ${email} already exists. Use "npm run create-admin -- --promote" only to promote other accounts.`);
      return;
    }
    throw new Error(`${email} is already registered as a ${existing.role}. Use --promote ${email} to convert that account into an administrator.`);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await User.create({ name, email, passwordHash, role: ROLES.ADMIN, isActive: true, isDemo: false });
  console.log(`[create-admin] Administrator created: ${admin.email} (${admin.name}).`);
}

main()
  .then(() => disconnectDB())
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error('[create-admin] failed:', err.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
