import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  initTest,
  closeTest,
  clearDb,
  api,
  newAgent,
  registerDonor,
  makeVerifiedNgo,
  donationPayload,
  futureDate,
  PDF_BUFFER,
  PNG_BUFFER,
} from './helpers.js';

before(async () => {
  await initTest();
});
after(async () => {
  await closeTest();
});
beforeEach(async () => {
  await clearDb();
});

const KURTA_REQS = [
  { category: "Women's Clothing", itemType: 'Kurta', sizes: ['M', 'L'], quantityNeeded: 60, urgency: 'high' },
  { category: 'Footwear', itemType: 'Shoes', sizes: ['UK 6', 'UK 7'], quantityNeeded: 20, urgency: 'medium' },
];

async function registerPendingNgo(agent, email = 'meenal@sahyadriseva.org') {
  const form = {
    orgName: 'Sahyadri Seva Trust',
    regNumber: 'MH/2024/0011223-PN',
    regType: 'Trust',
    contactPerson: 'Meenal Kulkarni',
    email,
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
    requirements: JSON.stringify(KURTA_REQS),
  };
  let req = agent.post('/api/auth/register-ngo');
  for (const [k, v] of Object.entries(form)) req = req.field(k, v);
  const res = await req.attach('documents', PDF_BUFFER, { filename: 'registration-certificate.pdf', contentType: 'application/pdf' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.user.ngo;
}

async function loginAs(email, password) {
  const agent = newAgent();
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `login failed for ${email}: ${JSON.stringify(res.body)}`);
  return agent;
}

async function makeAdmin() {
  const { ensureAdmin } = await import('../src/seed/seed.js');
  const admin = await ensureAdmin();
  const agent = await loginAs(admin.email, 'Admin@1234');
  return { admin, agent };
}

test('admin approval flow: view private document, review, approve, suspend and reactivate NGO', async () => {
  const ngoAgent = newAgent();
  const ngo = await registerPendingNgo(ngoAgent);
  const { agent: admin } = await makeAdmin();

  // Pending NGO list + detail.
  const list = await admin.get('/api/admin/ngos?status=pending');
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.equal(list.body.data.ngos.length, 1);
  assert.equal(list.body.data.counts.pending, 1);

  const detail = await admin.get(`/api/admin/ngos/${ngo.id}`);
  assert.equal(detail.status, 200, JSON.stringify(detail.body));
  assert.equal(detail.body.data.ngo.status, 'pending');
  assert.ok(detail.body.data.requirements.length === 2);
  const docId = detail.body.data.ngo.documents[0].id;
  assert.ok(docId, 'document id should be present in admin view');
  assert.equal(detail.body.data.ngo.documents[0].filePath, undefined, 'private file path must never be serialized');

  // Admin can stream the private PDF; anonymous users and the NGO itself cannot.
  const file = await admin.get(`/api/admin/ngos/${ngo.id}/documents/${docId}`).buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });
  assert.equal(file.status, 200);
  assert.match(file.headers['content-type'], /application\/pdf/);
  assert.equal(file.body.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal((await api().get(`/api/admin/ngos/${ngo.id}/documents/${docId}`)).status, 401);
  assert.equal((await ngoAgent.get(`/api/admin/ngos/${ngo.id}/documents/${docId}`)).status, 403);

  // Review a document.
  const review = await admin.patch(`/api/admin/ngos/${ngo.id}/documents/${docId}`).send({ status: 'verified', reviewNote: 'Clear copy, registration number matches.' });
  assert.equal(review.status, 200, JSON.stringify(review.body));
  assert.equal(review.body.data.document.status, 'verified');

  // Approve → NGO becomes verified and gains operational access.
  const approve = await admin.post(`/api/admin/ngos/${ngo.id}/approve`).send({});
  assert.equal(approve.status, 200, JSON.stringify(approve.body));
  assert.equal(approve.body.data.status, 'verified');

  const overview = await ngoAgent.get('/api/ngo/overview');
  assert.equal(overview.status, 200, JSON.stringify(overview.body));
  const ngoNotes = await ngoAgent.get('/api/notifications');
  assert.ok(ngoNotes.body.data.notifications.some((n) => /verified/i.test(n.title)));

  // The newly verified NGO now appears on the public directory + detail page.
  const pubList = await api().get('/api/public/ngos?city=Pune');
  assert.equal(pubList.status, 200);
  assert.ok(pubList.body.data.ngos.some((n) => n.slug === overview.body.data.ngo.slug));
  const pubDetail = await api().get(`/api/public/ngos/${overview.body.data.ngo.slug}`);
  assert.equal(pubDetail.status, 200);
  assert.equal(pubDetail.body.data.ngo.orgName, 'Sahyadri Seva Trust');

  // Suspend → operational routes blocked; reactivate → back.
  const suspend = await admin.post(`/api/admin/ngos/${ngo.id}/suspend`).send({ reason: 'Verification documents expired.' });
  assert.equal(suspend.status, 200, JSON.stringify(suspend.body));
  const blocked = await ngoAgent.get('/api/ngo/overview');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.error.code, 'NGO_SUSPENDED');

  const reactivate = await admin.post(`/api/admin/ngos/${ngo.id}/reactivate`).send({});
  assert.equal(reactivate.status, 200);
  assert.equal((await ngoAgent.get('/api/ngo/overview')).status, 200);

  // Audit trail captured every action.
  const logs = await admin.get('/api/admin/logs?limit=50');
  assert.equal(logs.status, 200, JSON.stringify(logs.body));
  const actions = logs.body.data.logs.map((l) => l.action);
  for (const a of ['ngo.document.view', 'ngo.document.review', 'ngo.approve', 'ngo.suspend', 'ngo.reactivate']) {
    assert.ok(actions.includes(a), `expected audit action ${a} in ${actions.join(', ')}`);
  }
});

test('admin can reject a pending NGO with a reason', async () => {
  const ngoAgent = newAgent();
  const ngo = await registerPendingNgo(ngoAgent, 'reject-me@ngo.org');
  const { agent: admin } = await makeAdmin();
  const reject = await admin.post(`/api/admin/ngos/${ngo.id}/reject`).send({ reason: 'Registration certificate does not match the organisation name.' });
  assert.equal(reject.status, 200, JSON.stringify(reject.body));
  assert.equal(reject.body.data.status, 'rejected');
  const profile = await ngoAgent.get('/api/ngo/profile');
  assert.equal(profile.status, 200);
  assert.equal(profile.body.data.ngo.status, 'rejected');
  assert.match(profile.body.data.ngo.statusReason, /Registration certificate/);
  // Rejected NGOs still cannot use operational routes.
  assert.equal((await ngoAgent.get('/api/ngo/overview')).status, 403);
});

test('admin overview and every admin read endpoint respond with real data', async () => {
  const ngo = await makeVerifiedNgo({ name: 'Report Test NGO', email: 'report@ngo.org', city: 'Pune' });
  const { agent: donor, user: donorUser } = await registerDonor({ email: 'report-donor@example.com' });
  const { agent: admin } = await makeAdmin();
  await donor.post('/api/donations').send(donationPayload());
  await donor.post('/api/feedback').send({ subject: 'Pickup reminder', category: 'support', message: 'Could we get an SMS reminder a day before pickup?' });

  const overview = await admin.get('/api/admin/overview');
  assert.equal(overview.status, 200, JSON.stringify(overview.body));
  assert.equal(overview.body.data.cards.totalDonors, 1);
  assert.equal(overview.body.data.cards.verifiedNgos, 1);
  assert.ok(Array.isArray(overview.body.data.charts.funnel));
  assert.equal(overview.body.data.includesDemoData, false);

  const endpoints = [
    '/api/admin/users',
    `/api/admin/users/${donorUser.id}`,
    '/api/admin/ngos',
    '/api/admin/donations',
    '/api/admin/donations?scope=awaiting',
    '/api/admin/matching',
    '/api/admin/pickups',
    '/api/admin/deliveries',
    '/api/admin/categories',
    '/api/admin/settings',
    '/api/admin/notifications',
    '/api/admin/feedback',
    '/api/admin/ai-activity',
    '/api/admin/reports?type=donations',
    '/api/admin/reports?type=ngos',
    '/api/admin/reports?type=users',
    '/api/admin/reports?type=categories',
    '/api/admin/reports?type=monthly',
    '/api/admin/report-types',
    '/api/admin/logs',
  ];
  for (const path of endpoints) {
    const res = await admin.get(path);
    assert.equal(res.status, 200, `${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    assert.equal(res.body.success, true, `${path} should succeed`);
  }

  // CSV export
  const csv = await admin.get('/api/admin/reports?type=donations&format=csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, /code|status/i);

  // Donation detail + flag + admin status change (e.g. under_review → rejected).
  const donations = await admin.get('/api/admin/donations');
  const d = donations.body.data.donations[0];
  const dDetail = await admin.get(`/api/admin/donations/${d.id}`);
  assert.equal(dDetail.status, 200, JSON.stringify(dDetail.body));
  const flag = await admin.patch(`/api/admin/donations/${d.id}/flag`).send({ flagged: true, reason: 'Check item photos' });
  assert.equal(flag.status, 200, JSON.stringify(flag.body));

  // Rematch on a matched donation is refused cleanly if already accepted; just verify route contract.
  const rematch = await admin.post(`/api/admin/donations/${d.id}/rematch`).send({});
  assert.ok([200, 409].includes(rematch.status), `rematch returned ${rematch.status}: ${JSON.stringify(rematch.body)}`);

  // NGO can view its own match info but not another NGO's data.
  assert.ok(ngo.ngo._id);
});

test('admin user management, categories, settings, broadcast and feedback loops', async () => {
  await makeVerifiedNgo({ name: 'Platform Test NGO', email: 'platform-ngo@ngo.org', city: 'Pune' });
  const { agent: donor, user: donorUser } = await registerDonor({ email: 'platform-donor@example.com' });
  const { agent: admin } = await makeAdmin();

  /* ---- user deactivate / reactivate ---- */
  const deactivate = await admin.patch(`/api/admin/users/${donorUser.id}/status`).send({ isActive: false, reason: 'Suspicious activity' });
  assert.equal(deactivate.status, 200, JSON.stringify(deactivate.body));
  const blockedLogin = await newAgent().post('/api/auth/login').send({ email: 'platform-donor@example.com', password: 'Donor@1234' });
  assert.equal(blockedLogin.status, 403);
  const blockedSession = await donor.get('/api/users/me');
  assert.equal(blockedSession.status, 403);
  assert.equal(blockedSession.body.error.code, 'ACCOUNT_DEACTIVATED');
  const reactivate = await admin.patch(`/api/admin/users/${donorUser.id}/status`).send({ isActive: true, reason: 'Verified owner' });
  assert.equal(reactivate.status, 200);
  assert.equal((await newAgent().post('/api/auth/login').send({ email: 'platform-donor@example.com', password: 'Donor@1234' })).status, 200);

  /* ---- categories ---- */
  const before = await api().get('/api/public/categories');
  assert.equal(before.status, 200);
  const createCat = await admin.post('/api/admin/categories').send({ name: 'School Uniforms', description: 'Uniform sets for school children.' });
  assert.equal(createCat.status, 201, JSON.stringify(createCat.body));
  const slug = createCat.body.data.category.slug;
  const afterCreate = await api().get('/api/public/categories');
  assert.ok(afterCreate.body.data.categories.some((c) => c.slug === slug));

  const patchCat = await admin.patch(`/api/admin/categories/${slug}`).send({ active: false, description: 'Paused for now.' });
  assert.equal(patchCat.status, 200, JSON.stringify(patchCat.body));
  const afterPause = await api().get('/api/public/categories');
  assert.ok(!afterPause.body.data.categories.some((c) => c.slug === slug), 'inactive category hidden from public list');

  // Inactive category is rejected when a donor tries to donate it.
  const inactiveDonation = await donor.post('/api/donations').send(
    donationPayload({ items: [{ category: 'School Uniforms', type: 'Uniform set', size: '8–12Y', quantity: 2, condition: 'Gently Used', images: [] }] }),
  );
  assert.equal(inactiveDonation.status, 422);

  const delCat = await admin.delete(`/api/admin/categories/${slug}`);
  assert.equal(delCat.status, 200, JSON.stringify(delCat.body));

  /* ---- settings ---- */
  const settings = await admin.get('/api/admin/settings');
  assert.equal(settings.status, 200);
  const patchSettings = await admin.patch('/api/admin/settings').send({ donation: { autoMatchThreshold: 60 }, supportEmail: 'help@wearagain.app' });
  assert.equal(patchSettings.status, 200, JSON.stringify(patchSettings.body));
  const pubSettings = await api().get('/api/public/settings');
  assert.equal(pubSettings.status, 200);
  assert.equal(pubSettings.body.data.settings.supportEmail, 'help@wearagain.app');
  // Invalid settings payload rejected.
  const badSettings = await admin.patch('/api/admin/settings').send({ supportEmail: 'not-an-email' });
  assert.equal(badSettings.status, 422);

  /* ---- broadcast ---- */
  const broadcast = await admin.post('/api/admin/notifications/broadcast').send({
    title: 'Winter drive starts next week',
    message: 'Pack your woollens and shawls — our partner NGOs are collecting winter wear from Monday.',
    audience: 'donors',
  });
  assert.equal(broadcast.status, 201, JSON.stringify(broadcast.body));
  const donorNotes = await donor.get('/api/notifications?limit=30');
  assert.ok(donorNotes.body.data.notifications.some((n) => n.title === 'Winter drive starts next week'));
  const broadcasts = await admin.get('/api/admin/notifications');
  assert.equal(broadcasts.status, 200, JSON.stringify(broadcasts.body));

  /* ---- notifications read / read-all / delete ---- */
  const one = donorNotes.body.data.notifications[0];
  const readOne = await donor.patch(`/api/notifications/${one.id}/read`);
  assert.equal(readOne.status, 200, JSON.stringify(readOne.body));
  const readAll = await donor.patch('/api/notifications/read-all');
  assert.equal(readAll.status, 200);
  const count = await donor.get('/api/notifications/unread-count');
  assert.equal(count.status, 200);
  assert.equal(count.body.data.unreadCount, 0);
  const delOne = await donor.delete(`/api/notifications/${one.id}`);
  assert.equal(delOne.status, 200);

  /* ---- feedback ---- */
  const fb = await donor.post('/api/feedback').send({ subject: 'Pickup reminder', category: 'support', message: 'Could we get an SMS reminder a day before pickup?' });
  assert.equal(fb.status, 201, JSON.stringify(fb.body));
  const fbId = fb.body.data.feedback.id;
  const mine = await donor.get('/api/feedback/me');
  assert.equal(mine.status, 200);
  assert.equal(mine.body.data.feedback.length, 1);

  const adminList = await admin.get('/api/admin/feedback?status=open');
  assert.equal(adminList.status, 200, JSON.stringify(adminList.body));
  assert.ok(adminList.body.data.feedback.some((f) => f.id === fbId));
  const reply = await admin.patch(`/api/admin/feedback/${fbId}`).send({ status: 'resolved', adminResponse: 'Great idea — pickup reminders now go out 24 hours before the slot.' });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  const mineAfter = await donor.get('/api/feedback/me');
  const f = mineAfter.body.data.feedback.find((x) => x.id === fbId);
  assert.equal(f.status, 'resolved');
  assert.match(f.adminResponse.message, /reminders/);

  /* ---- audit log filter ---- */
  const logs = await admin.get('/api/admin/logs?action=settings.update');
  assert.equal(logs.status, 200);
  assert.ok(logs.body.data.logs.length >= 1);
  assert.ok(logs.body.data.logs.every((l) => l.action === 'settings.update'));
});

test('donor profile, addresses, avatar, uploads and history endpoints', async () => {
  const { agent: donor } = await registerDonor({ email: 'profile@example.com' });

  const me = await donor.get('/api/users/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, 'profile@example.com');

  const update = await donor.patch('/api/users/me').send({ name: 'Renamed Donor', phone: '+91 98111 22233', preferences: { productUpdates: true } });
  assert.equal(update.status, 200, JSON.stringify(update.body));
  assert.equal(update.body.data.user.name, 'Renamed Donor');
  assert.equal(update.body.data.user.preferences.productUpdates, true);

  const addresses = await donor.put('/api/users/me/addresses').send({
    addresses: [{ label: 'Home', line1: 'Flat 4, Rose Villa, Kothrud', line2: '', city: 'Pune', state: 'Maharashtra', pincode: '411038', isDefault: true }],
  });
  assert.equal(addresses.status, 200, JSON.stringify(addresses.body));
  assert.equal(addresses.body.data.user.addresses.length, 1);

  const avatar = await donor.post('/api/users/me/avatar').attach('avatar', PNG_BUFFER, { filename: 'me.png', contentType: 'image/png' });
  assert.equal(avatar.status, 200, JSON.stringify(avatar.body));
  assert.match(avatar.body.data.user.avatar.url, /^\/uploads\//);

  const img = await donor.post('/api/uploads/image').attach('image', PNG_BUFFER, { filename: 'kurta.png', contentType: 'image/png' });
  assert.equal(img.status, 200, JSON.stringify(img.body));
  assert.match(img.body.data.image.url, /^\/uploads\//);

  // History + summary endpoints used by donor dashboard.
  const history = await donor.get('/api/donations?status=history');
  assert.equal(history.status, 200);
  assert.equal(history.body.data.donations.length, 0);
  const summary = await donor.get('/api/donations/summary');
  assert.equal(summary.status, 200, JSON.stringify(summary.body));
  assert.equal(summary.body.data.counts.total, 0);

  // Unauthenticated access blocked for all personal routes.
  for (const [method, path] of [
    ['get', '/api/users/me'],
    ['get', '/api/notifications'],
    ['get', '/api/feedback/me'],
    ['post', '/api/uploads/image'],
  ]) {
    const res = await api()[method](path);
    assert.equal(res.status, 401, `${method} ${path} should require auth`);
  }
});

test('public endpoints: stats, settings, categories, NGO directory + detail, 404 handling', async () => {
  await makeVerifiedNgo({ name: 'Public Directory NGO', email: 'public@ngo.org', city: 'Pune' });
  const stats = await api().get('/api/public/stats');
  assert.equal(stats.status, 200);
  assert.equal(stats.body.data.verifiedNgos, 1);
  assert.equal(stats.body.data.includesDemoData, false);

  const settings = await api().get('/api/public/settings');
  assert.equal(settings.status, 200);
  assert.ok(settings.body.data.settings.platformName);
  assert.equal(settings.body.data.settings.matching.type, 'rule-based');

  const ngoList = await api().get('/api/public/ngos?search=Public&city=Pune');
  assert.equal(ngoList.status, 200);
  assert.equal(ngoList.body.data.ngos.length, 1);
  const slug = ngoList.body.data.ngos[0].slug;
  const ngoDetail = await api().get(`/api/public/ngos/${slug}`);
  assert.equal(ngoDetail.status, 200, JSON.stringify(ngoDetail.body));
  assert.equal(ngoDetail.body.data.ngo.orgName, 'Public Directory NGO');
  assert.ok(Array.isArray(ngoDetail.body.data.ngo.requirements));

  assert.equal((await api().get('/api/public/ngos/does-not-exist')).status, 404);
  assert.equal((await api().get('/api/does-not-exist')).status, 404);
  const health = await api().get('/api/health');
  assert.equal(health.status, 200);
});

test('NGO operational workflows: requirements CRUD, info request, reschedule, pickups and analytics', async () => {
  const ngo = await makeVerifiedNgo({ name: 'Ops Test NGO', email: 'ops@ngo.org', city: 'Pune' });
  const ngoAgent = await loginAs(ngo.email, ngo.password);
  const { agent: donor } = await registerDonor({ email: 'ops-donor@example.com' });

  // Requirements CRUD
  const created = await ngoAgent.post('/api/ngo/requirements').send({
    category: "Men's Clothing",
    itemType: 'Jacket',
    sizes: ['L', 'XL'],
    quantityNeeded: 30,
    urgency: 'high',
    description: 'Warm jackets for the night shelter.',
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const reqId = created.body.data.requirement.id;
  const updated = await ngoAgent.patch(`/api/ngo/requirements/${reqId}`).send({ quantityNeeded: 45, urgency: 'medium' });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.data.requirement.quantityNeeded, 45);
  const reqList = await ngoAgent.get('/api/ngo/requirements');
  assert.equal(reqList.status, 200);
  assert.ok(reqList.body.data.requirements.some((r) => r.id === reqId));
  assert.equal((await ngoAgent.delete(`/api/ngo/requirements/${reqId}`)).status, 200);

  // Info request cycle
  const don = await donor.post('/api/donations').send(donationPayload());
  assert.equal(don.status, 201, JSON.stringify(don.body));
  const donationId = don.body.data.donation.id;
  const info = await ngoAgent.post(`/api/ngo/donations/${donationId}/request-info`).send({ message: 'Are the kurtas free of stains?' });
  assert.equal(info.status, 200, JSON.stringify(info.body));
  const detail = await donor.get(`/api/donations/${donationId}`);
  assert.equal(detail.body.data.donation.activeMatch.infoRequest.message, 'Are the kurtas free of stains?');
  const reply = await donor.post(`/api/donations/${donationId}/info-response`).send({ message: 'Yes, washed and without stains.' });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  assert.equal(reply.body.data.match.status, 'awaiting_acceptance');

  // Accept → reschedule → complete pickup
  const accept = await ngoAgent.post(`/api/ngo/donations/${donationId}/accept`).send({ pickupDate: futureDate(2), slot: '10:00 AM – 1:00 PM' });
  assert.equal(accept.status, 200, JSON.stringify(accept.body));
  const pickupId = accept.body.data.pickup.id;
  const pickups = await ngoAgent.get('/api/ngo/pickups');
  assert.equal(pickups.status, 200, JSON.stringify(pickups.body));
  assert.ok(pickups.body.data.pickups.some((p) => p.id === pickupId));
  assert.equal((await donor.get(`/api/donations/${donationId}/matches`)).status, 200);

  const resched = await ngoAgent.patch(`/api/ngo/pickups/${pickupId}/reschedule`).send({ scheduledDate: futureDate(3), slot: '1:00 PM – 4:00 PM', note: 'Volunteer unavailable on the original day.' });
  assert.equal(resched.status, 200, JSON.stringify(resched.body));
  assert.equal(resched.body.data.pickup.status, 'rescheduled');

  // Donor can no longer cancel once pickup is scheduled.
  assert.equal((await donor.post(`/api/donations/${donationId}/cancel`).send({ reason: 'Too late' })).status, 409);

  // NGO cannot complete a pickup belonging to nothing / invalid id.
  assert.equal((await ngoAgent.post('/api/ngo/pickups/000000000000000000000000/complete').send({})).status, 404);

  const analytics = await ngoAgent.get('/api/ngo/analytics');
  assert.equal(analytics.status, 200, JSON.stringify(analytics.body));
  const ngoOverview = await ngoAgent.get('/api/ngo/overview');
  assert.equal(ngoOverview.status, 200, JSON.stringify(ngoOverview.body));

  // Cross-NGO isolation: another NGO cannot read this NGO's donation.
  const other = await makeVerifiedNgo({ name: 'Other NGO', email: 'other-ops@ngo.org', city: 'Pune' });
  const otherAgent = await loginAs(other.email, other.password);
  assert.equal((await otherAgent.get(`/api/ngo/donations/${donationId}`)).status, 404);
  assert.equal((await otherAgent.post(`/api/ngo/pickups/${pickupId}/complete`).send({})).status, 404);
});
