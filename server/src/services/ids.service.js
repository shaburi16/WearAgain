import crypto from 'node:crypto';
import { Donation } from '../models/Donation.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomSuffix(length = 4) {
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Human-friendly donation code, e.g. WA-2612-K7Q2. Retries on collision. */
export async function generateDonationCode() {
  const now = new Date();
  const yymm = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = `WA-${yymm}-${randomSuffix(4)}`;
    // eslint-disable-next-line no-await-in-loop
    const exists = await Donation.exists({ code });
    if (!exists) return code;
  }
  return `WA-${yymm}-${randomSuffix(8)}`;
}

/** URL-safe random id for chat sessions and guest identifiers. */
export function randomSessionId() {
  return crypto.randomUUID();
}
