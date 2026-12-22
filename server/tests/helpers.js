/**
 * Shared helpers for WearAgain API tests (node:test + supertest).
 * Env vars are set BEFORE any src module is imported (all src imports are dynamic).
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'wearagain-test-secret';
process.env.AI_PROVIDER = 'demo';
process.env.PERSIST_EMBEDDED_DB = 'false';
process.env.AUTO_SEED = 'false';
delete process.env.MONGODB_URI;

import supertest from 'supertest';
import crypto from 'node:crypto';

let ctx = null;

export async function initTest() {
  const { connectDB, disconnectDB } = await import('../src/config/db.js');
  const { createApp } = await import('../src/app.js');
  const mongoose = (await import('mongoose')).default;
  await connectDB({ quiet: true });
  const app = createApp();
  ctx = { app, mongoose, disconnectDB };
  return ctx;
}

export async function closeTest() {
  if (ctx) {
    await ctx.disconnectDB();
    ctx = null;
  }
}

export async function clearDb() {
  if (!ctx || !ctx.mongoose.connection.db) await initTest();
  const { mongoose } = ctx;
  const db = mongoose.connection.db;
  const cols = await db.collections();
  await Promise.all(cols.map((c) => c.deleteMany({})));
  const { invalidateSettings } = await import('../src/services/settings.service.js');
  invalidateSettings();
}

export function api() {
  return supertest(ctx.app);
}

export function newAgent() {
  return supertest.agent(ctx.app);
}

export function futureDate(days = 3) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** A valid 1x1 PNG buffer so upload middleware accepts it as a real image. */
export const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export const PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');

export const DEFAULT_REQUIREMENTS = [
  { category: "Women's Clothing", itemType: 'Kurta', sizes: ['S', 'M', 'L', 'XL'], quantityNeeded: 100, urgency: 'high' },
  { category: "Men's Clothing", itemType: 'Shirt', sizes: ['M', 'L', 'XL'], quantityNeeded: 80, urgency: 'medium' },
  { category: "Children's Clothing", itemType: 'T-shirt', sizes: ['2–5Y', '5–8Y', '8–12Y'], quantityNeeded: 80, urgency: 'high' },
  { category: 'Footwear', itemType: 'Sneakers', sizes: ['UK 6', 'UK 7', 'UK 8', 'UK 9'], quantityNeeded: 50, urgency: 'low' },
];

/** Create a verified NGO directly in the DB (bypassing admin approval) for matching tests. */
export async function makeVerifiedNgo({ name, email, password = 'Ngo@12345', city = 'Pune', state = 'Maharashtra', requirements = DEFAULT_REQUIREMENTS, serviceAreas, maxOpen = 8, accepting = true } = {}) {
  const { User } = await import('../src/models/User.js');
  const { Ngo } = await import('../src/models/Ngo.js');
  const { NgoRequirement } = await import('../src/models/NgoRequirement.js');
  const { findCity, ROLES, NGO_STATUS } = await import('../src/config/constants.js');
  const { slugify } = await import('../src/utils/helpers.js');

  const contact = `${name} Contact`;
  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name: contact, email, passwordHash, phone: '+91 98220 11111', role: ROLES.NGO });
  const cityInfo = findCity(city, state) || {};
  const ngo = await Ngo.create({
    user: user._id,
    orgName: name,
    slug: `${slugify(name)}-${crypto.randomBytes(3).toString('hex')}`,
    regNumber: `REG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    regType: 'Trust',
    contactPerson: contact,
    email,
    phone: '+91 98220 11111',
    foundedYear: 2015,
    description: `${name} is a verified test NGO that redistributes clean clothing to families in ${city}.`,
    address: { line1: '12 Test Road', line2: '', city, state, pincode: '411001' },
    location: { city, state, lat: cityInfo.lat, lng: cityInfo.lng },
    focusAreas: ['Clothing access'],
    serviceAreas: serviceAreas || [city],
    operatingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    status: NGO_STATUS.VERIFIED,
    verifiedAt: new Date(),
    capacity: { maxOpenDonations: maxOpen },
    acceptingDonations: accepting,
  });
  const reqs = [];
  for (const r of requirements) {
    reqs.push(
      await NgoRequirement.create({
        ngo: ngo._id,
        category: r.category,
        itemType: r.itemType || '',
        sizes: r.sizes || [],
        quantityNeeded: r.quantityNeeded || 50,
        quantityFulfilled: r.quantityFulfilled || 0,
        urgency: r.urgency || 'medium',
        description: r.description || '',
        status: 'active',
        createdBy: user._id,
      }),
    );
  }
  return { user, ngo, requirements: reqs, email, password };
}

/** Register a donor through the public API and return the agent (with auth cookie). */
export async function registerDonor({ name = 'Test Donor', email, password = 'Donor@1234', phone = '+91 98230 00000' } = {}) {
  const agent = newAgent();
  const res = await agent.post('/api/auth/register').send({ name, email, password, phone });
  if (res.status !== 201) throw new Error(`registerDonor failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body.data.user, email, password };
}

export function donationPayload(overrides = {}) {
  return {
    items: [
      {
        category: "Women's Clothing",
        type: 'Kurta',
        size: 'M',
        quantity: 2,
        condition: 'Like New',
        color: 'Indigo',
        description: 'Clean cotton kurta.',
        images: [],
      },
    ],
    pickupAddress: { label: 'Home', line1: '12 Test Lane, Kothrud', line2: '', city: 'Pune', state: 'Maharashtra', pincode: '411038' },
    preferredPickupDate: futureDate(3),
    preferredPickupSlot: '10:00 AM – 1:00 PM',
    instructions: 'Call on arrival.',
    ...overrides,
  };
}
