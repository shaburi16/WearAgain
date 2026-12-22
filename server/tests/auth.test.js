import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initTest, closeTest, clearDb, api, newAgent, registerDonor, makeVerifiedNgo, PDF_BUFFER, DEFAULT_REQUIREMENTS } from './helpers.js';

before(async () => {
  await initTest();
});
after(async () => {
  await closeTest();
});
beforeEach(async () => {
  await clearDb();
});

test('donor registration, login, session, logout and duplicate/invalid guards', async () => {
  const agent = newAgent();

  // Invalid body
  const bad = await agent.post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: '123' });
  assert.equal(bad.status, 422);
  assert.equal(bad.body.success, false);

  // Role escalation via public registration is ignored — always a donor.
  const reg = await agent.post('/api/auth/register').send({ name: 'Asha Tester', email: 'asha.test@example.com', password: 'Donor@1234', role: 'admin', isAdmin: true });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.data.user.role, 'donor');
  const cookie = reg.headers['set-cookie']?.join(';') || '';
  assert.match(cookie, /wearagain_token=/);
  assert.match(cookie, /HttpOnly/i);

  // Duplicate email
  const dup = await newAgent().post('/api/auth/register').send({ name: 'Another', email: 'asha.test@example.com', password: 'Donor@1234' });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error.code, 'EMAIL_TAKEN');

  // Session works
  const me = await agent.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, 'asha.test@example.com');

  // Wrong password
  const wrong = await newAgent().post('/api/auth/login').send({ email: 'asha.test@example.com', password: 'WrongPass@123' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');

  // Logout clears the cookie and blocks protected routes
  const out = await agent.post('/api/auth/logout');
  assert.equal(out.status, 200);
  const afterLogout = await agent.get('/api/auth/me');
  assert.equal(afterLogout.status, 401);

  // Login again
  const login = await newAgent().post('/api/auth/login').send({ email: 'ASHA.TEST@example.com', password: 'Donor@1234' });
  assert.equal(login.status, 200);
  assert.equal(login.body.data.user.role, 'donor');
});

test('forgot password → reset link → reset → old password rejected, new password works', async () => {
  await registerDonor({ email: 'reset@example.com', password: 'OldPass@1234' });

  const unknown = await api().post('/api/auth/forgot-password').send({ email: 'nobody@example.com' });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.data.devResetUrl, undefined);

  const forgot = await api().post('/api/auth/forgot-password').send({ email: 'reset@example.com' });
  assert.equal(forgot.status, 200);
  const resetUrl = forgot.body.data.devResetUrl;
  assert.ok(resetUrl, 'devResetUrl should be returned when SMTP is not configured outside production');
  const token = new URL(resetUrl).searchParams.get('token');
  assert.ok(token);

  const weak = await api().post('/api/auth/reset-password').send({ token, password: 'short' });
  assert.equal(weak.status, 422);

  const reset = await api().post('/api/auth/reset-password').send({ token, password: 'NewPass@1234' });
  assert.equal(reset.status, 200);

  // Token is single-use
  const reuse = await api().post('/api/auth/reset-password').send({ token, password: 'Another@1234' });
  assert.equal(reuse.status, 400);

  const oldLogin = await newAgent().post('/api/auth/login').send({ email: 'reset@example.com', password: 'OldPass@1234' });
  assert.equal(oldLogin.status, 401);
  const newLogin = await newAgent().post('/api/auth/login').send({ email: 'reset@example.com', password: 'NewPass@1234' });
  assert.equal(newLogin.status, 200);
});

test('change password while signed in', async () => {
  const { agent } = await registerDonor({ email: 'change@example.com', password: 'Start@1234' });
  const wrong = await agent.post('/api/auth/change-password').send({ currentPassword: 'Nope@1234', newPassword: 'Next@12345' });
  assert.equal(wrong.status, 422);
  const ok = await agent.post('/api/auth/change-password').send({ currentPassword: 'Start@1234', newPassword: 'Next@12345' });
  assert.equal(ok.status, 200);
  const login = await newAgent().post('/api/auth/login').send({ email: 'change@example.com', password: 'Next@12345' });
  assert.equal(login.status, 200);
});

test('NGO registration stays pending, cannot use operational routes until approved, and role guards hold', async () => {
  const agent = newAgent();
  const form = {
    orgName: 'Sahyadri Seva Trust',
    regNumber: 'MH/2024/0011223-PN',
    regType: 'Trust',
    contactPerson: 'Meenal Kulkarni',
    email: 'meenal@sahyadriseva.org',
    password: 'Ngo@12345',
    phone: '+91 98220 12345',
    website: 'sahyadriseva.org',
    foundedYear: '2019',
    description: 'Sahyadri Seva Trust works with families in Pune to make clean everyday clothing accessible through a community wardrobe.',
    addressLine1: '21, Ganesh Nagar',
    addressLine2: 'Kothrud',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411038',
    focusAreas: JSON.stringify(['Family clothing', 'Children education']),
    serviceAreas: JSON.stringify(['Pune']),
    docTypes: JSON.stringify(['registration_certificate']),
    requirements: JSON.stringify([
      { category: "Women's Clothing", itemType: 'Kurta', sizes: ['M', 'L'], quantityNeeded: 40, urgency: 'high', description: 'Everyday kurtas.' },
      { category: 'Footwear', itemType: 'Shoes', sizes: ['UK 6', 'UK 7'], quantityNeeded: 20, urgency: 'medium' },
    ]),
  };

  // Missing documents → 422 and no account is created.
  let req = agent.post('/api/auth/register-ngo');
  for (const [k, v] of Object.entries(form)) req = req.field(k, v);
  const noDocs = await req;
  assert.equal(noDocs.status, 422);

  req = agent.post('/api/auth/register-ngo');
  for (const [k, v] of Object.entries(form)) req = req.field(k, v);
  const created = await req.attach('documents', PDF_BUFFER, { filename: 'registration-certificate.pdf', contentType: 'application/pdf' });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.user.role, 'ngo');
  assert.equal(created.body.data.user.ngo.status, 'pending');

  // Pending NGO can read/update its own profile…
  const profile = await agent.get('/api/ngo/profile');
  assert.equal(profile.status, 200);
  assert.equal(profile.body.data.ngo.status, 'pending');
  assert.ok(profile.body.data.ngo.documents.length >= 1);
  assert.equal(profile.body.data.ngo.documents[0].filePath, undefined);

  // …but operational routes are blocked with NGO_PENDING.
  const overview = await agent.get('/api/ngo/overview');
  assert.equal(overview.status, 403);
  assert.equal(overview.body.error.code, 'NGO_PENDING');
  const donations = await agent.get('/api/ngo/donations');
  assert.equal(donations.status, 403);

  // NGO cannot access admin or donor routes.
  assert.equal((await agent.get('/api/admin/overview')).status, 403);
  assert.equal((await agent.get('/api/donations')).status, 403);

  // Unauthenticated requests are rejected.
  assert.equal((await api().get('/api/ngo/profile')).status, 401);
  assert.equal((await api().get('/api/admin/overview')).status, 401);
  assert.equal((await api().get('/api/donations')).status, 401);
});

test('donors can never access admin or NGO endpoints', async () => {
  const { agent } = await registerDonor({ email: 'guard@example.com' });
  const ngo = await makeVerifiedNgo({ name: 'Guard Test NGO', email: 'guard-ngo@example.com' });

  for (const path of ['/api/admin/overview', '/api/admin/users', '/api/admin/ngos', '/api/admin/settings', '/api/admin/logs']) {
    const res = await agent.get(path);
    assert.equal(res.status, 403, `${path} should be forbidden for donors`);
  }
  assert.equal((await agent.get('/api/ngo/overview')).status, 403);
  assert.equal((await agent.get('/api/ngo/donations')).status, 403);
  assert.equal((await agent.patch(`/api/ngo/profile`).send({ orgName: 'Hijack' })).status, 403);

  // An NGO cannot read donor routes either.
  const ngoAgent = newAgent();
  const login = await ngoAgent.post('/api/auth/login').send({ email: ngo.email, password: ngo.password });
  assert.equal(login.status, 200);
  assert.equal((await ngoAgent.get('/api/donations')).status, 403);
  assert.equal((await ngoAgent.get('/api/admin/overview')).status, 403);
});
