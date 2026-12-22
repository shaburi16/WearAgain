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

async function loginNgo(email, password = 'Ngo@12345') {
  const agent = newAgent();
  const res = await agent.post('/api/auth/login').send({ email, password });
  assert.equal(res.status, 200, `NGO login failed: ${JSON.stringify(res.body)}`);
  return agent;
}

test('auto-matched donation completes the full lifecycle through donor, NGO and public stats', async () => {
  const ngo = await makeVerifiedNgo({ name: 'Seva Test Foundation', email: 'seva@test.org', city: 'Pune' });
  const { agent: donor } = await registerDonor({ email: 'lifecycle@example.com' });
  const ngoAgent = await loginNgo(ngo.email);

  // 1. Donor submits a donation → rule-based engine auto-assigns the top NGO.
  const createRes = await donor.post('/api/donations').send(donationPayload());
  assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
  const { donation, assigned, match } = createRes.body.data;
  assert.equal(assigned, true);
  assert.equal(donation.status, 'matched');
  assert.equal(donation.ngo.orgName, 'Seva Test Foundation');
  assert.ok(match.score >= 55 && match.score <= 100, `unexpected score ${match.score}`);
  assert.equal(match.method, 'rule-based-v1');
  assert.equal(match.breakdown.length, 7);
  assert.deepEqual(
    match.breakdown.map((b) => b.criterion),
    ['category', 'typeSpecificity', 'size', 'condition', 'need', 'capacity', 'location'],
  );
  assert.ok(match.reasons.length > 0);
  assert.ok(match.breakdown.every((b) => typeof b.earned === 'number' && typeof b.weight === 'number' && b.reason));
  const donationId = donation.id;

  // 2. Donor can view the match breakdown.
  const matchesRes = await donor.get(`/api/donations/${donationId}/matches`);
  assert.equal(matchesRes.status, 200);
  assert.ok(matchesRes.body.data.savedMatches.length >= 1);
  assert.equal(matchesRes.body.data.savedMatches[0].score, match.score);
  assert.equal(matchesRes.body.data.savedMatches[0].breakdown.length, 7);

  // 3. NGO sees it in incoming and can open it.
  const incoming = await ngoAgent.get('/api/ngo/donations?scope=incoming');
  assert.equal(incoming.status, 200);
  assert.ok(incoming.body.data.donations.some((d) => d.id === donationId));

  // 4. NGO accepts and schedules a pickup.
  const accept = await ngoAgent.post(`/api/ngo/donations/${donationId}/accept`).send({ pickupDate: futureDate(2), slot: '10:00 AM – 1:00 PM', note: 'Our volunteer will come at 11 am.' });
  assert.equal(accept.status, 200, JSON.stringify(accept.body));
  assert.equal(accept.body.data.donation.status, 'pickup_scheduled');
  const pickupId = accept.body.data.pickup.id;

  // Donor cannot cancel after acceptance.
  const cancelLate = await donor.post(`/api/donations/${donationId}/cancel`).send({ reason: 'Changed my mind' });
  assert.equal(cancelLate.status, 409);

  // 5. Pickup completed → picked up + delivery pending.
  const completePickup = await ngoAgent.post(`/api/ngo/pickups/${pickupId}/complete`).send({ collectedQuantity: 2, notes: 'All items collected in good condition.' });
  assert.equal(completePickup.status, 200, JSON.stringify(completePickup.body));
  assert.equal(completePickup.body.data.donation.status, 'picked_up');
  assert.equal(completePickup.body.data.delivery.status, 'pending');
  const deliveryId = completePickup.body.data.delivery.id;

  // 6. Dispatch → in transit; deliver → delivered; complete → completed.
  const dispatch = await ngoAgent.post(`/api/ngo/deliveries/${deliveryId}/dispatch`);
  assert.equal(dispatch.status, 200, JSON.stringify(dispatch.body));
  assert.equal(dispatch.body.data.delivery.status, 'in_transit');

  const deliver = await ngoAgent.post(`/api/ngo/deliveries/${deliveryId}/deliver`).send({ receivedBy: 'Store keeper', receivedQuantity: 2 });
  assert.equal(deliver.status, 200, JSON.stringify(deliver.body));
  assert.equal(deliver.body.data.delivery.status, 'delivered');

  const complete = await ngoAgent.post(`/api/ngo/donations/${donationId}/complete`);
  assert.equal(complete.status, 200, JSON.stringify(complete.body));
  assert.equal(complete.body.data.donation.status, 'completed');

  // 7. NGO records a distribution for the completed donation.
  const dist = await ngoAgent.post('/api/ngo/distributions').send({
    items: [{ category: "Women's Clothing", type: 'Kurta', size: 'M', quantity: 2 }],
    distributionDate: futureDate(0),
    beneficiaryGroup: 'Women at the Kothrud tailoring centre',
    beneficiaryCount: 2,
    location: 'Kothrud, Pune',
    notes: 'Handed over during the weekly clothes bank.',
    donationId,
  });
  assert.equal(dist.status, 201, JSON.stringify(dist.body));
  assert.equal(dist.body.data.record.totalQuantity, 2);
  assert.equal(dist.body.data.record.donationId, donationId);

  // Updating and deleting a distribution record works.
  const distId = dist.body.data.record.id;
  const upd = await ngoAgent.patch(`/api/ngo/distributions/${distId}`).send({
    items: [{ category: "Women's Clothing", type: 'Kurta', size: 'M', quantity: 2 }],
    distributionDate: futureDate(0),
    beneficiaryGroup: 'Women at the Kothrud tailoring centre',
    beneficiaryCount: 3,
    location: 'Kothrud, Pune',
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.body.data.record.beneficiaryCount, 3);

  // 8. Donor sees the completed donation with a full timeline and notifications.
  const detail = await donor.get(`/api/donations/${donationId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.donation.status, 'completed');
  assert.equal(detail.body.data.donation.stageIndex, 6);
  assert.ok(detail.body.data.timeline.stages.every((s) => s.state === 'done'));
  assert.equal(detail.body.data.distributions[0].id, distId);

  const notes = await donor.get('/api/notifications?limit=50');
  const titles = notes.body.data.notifications.map((n) => n.title);
  assert.ok(titles.some((t) => /is complete/i.test(t)), `expected completion notification, got ${titles.join(' | ')}`);
  assert.ok(titles.some((t) => /Pickup confirmed/i.test(t)));

  // 9. NGO analytics + overview reflect the completed donation.
  const analytics = await ngoAgent.get('/api/ngo/analytics');
  assert.equal(analytics.status, 200);
  const overview = await ngoAgent.get('/api/ngo/overview');
  assert.equal(overview.status, 200);

  // 10. Public impact stats are computed from real database data.
  const stats = await api().get('/api/public/stats');
  assert.equal(stats.status, 200);
  assert.equal(stats.body.data.totalClothesDonated, 2);
  assert.equal(stats.body.data.successfulDonations, 1);
  assert.equal(stats.body.data.verifiedNgos, 1);
  assert.equal(stats.body.data.totalDonors, 1);
  assert.equal(stats.body.data.peopleReached, 3);
  assert.equal(stats.body.data.includesDemoData, false);

  // Distribution delete
  const del = await ngoAgent.delete(`/api/ngo/distributions/${distId}`);
  assert.equal(del.status, 200);
});

test('drafts can be saved, edited, submitted and deleted — and are private to their owner', async () => {
  const ngo = await makeVerifiedNgo({ name: 'Draft Test NGO', email: 'draft-ngo@test.org', city: 'Pune' });
  const { agent: donorA } = await registerDonor({ email: 'draft-a@example.com' });
  const { agent: donorB } = await registerDonor({ email: 'draft-b@example.com' });

  const draftRes = await donorA.post('/api/donations').send(donationPayload({ saveAsDraft: true }));
  assert.equal(draftRes.status, 201, JSON.stringify(draftRes.body));
  assert.equal(draftRes.body.data.donation.status, 'draft');
  assert.equal(draftRes.body.data.assigned, undefined);
  const draftId = draftRes.body.data.donation.id;

  // No match was attempted for a draft.
  const { DonationMatch } = await import('../src/models/DonationMatch.js');
  assert.equal(await DonationMatch.countDocuments({ donation: draftId }), 0);

  // Hmm: draft creation requires the full payload validation (pickup date in range) which we supplied.

  // Another donor cannot read, edit, submit or delete it.
  assert.equal((await donorB.get(`/api/donations/${draftId}`)).status, 404);
  assert.equal((await donorB.patch(`/api/donations/${draftId}`).send({ instructions: 'Mine now' })).status, 404);
  assert.equal((await donorB.post(`/api/donations/${draftId}/submit`)).status, 404);
  assert.equal((await donorB.delete(`/api/donations/${draftId}`)).status, 404);

  // Owner edits items + instructions.
  const patch = await donorA.patch(`/api/donations/${draftId}`).send({
    instructions: 'Please pick up after 11 am.',
    items: [
      { category: "Women's Clothing", type: 'Kurta', size: 'L', quantity: 3, condition: 'Gently Used', color: 'Teal', description: 'Clean kurtas.', images: [] },
      { category: 'Footwear', type: 'Sneakers', size: 'UK 7', quantity: 1, condition: 'Like New', color: 'White', description: 'Washed sneakers.', images: [] },
    ],
  });
  assert.equal(patch.status, 200, JSON.stringify(patch.body));
  assert.equal(patch.body.data.donation.totalQuantity, 4);
  assert.equal(patch.body.data.donation.items.length, 2);
  assert.equal(patch.body.data.donation.instructions, 'Please pick up after 11 am.');

  // Invalid edit (inactive category) is rejected.
  const badPatch = await donorA.patch(`/api/donations/${draftId}`).send({
    items: [{ category: 'Spacesuits', type: 'Suit', size: 'M', quantity: 1, condition: 'Like New', images: [] }],
  });
  assert.equal(badPatch.status, 422);

  // Submit → matched via rule-based engine. Draft items are kept and replaced cleanly.
  const submit = await donorA.post(`/api/donations/${draftId}/submit`);
  assert.equal(submit.status, 200, JSON.stringify(submit.body));
  assert.equal(submit.body.data.donation.status, 'matched');
  assert.equal(submit.body.data.donation.ngo.orgName, 'Draft Test NGO');
  assert.equal(submit.body.data.donation.totalQuantity, 4);
  const { ClothingItem } = await import('../src/models/ClothingItem.js');
  assert.equal(await ClothingItem.countDocuments({ donation: draftId }), 2);

  // A submitted donation is no longer editable or deletable as a draft.
  assert.equal((await donorA.patch(`/api/donations/${draftId}`).send({ instructions: 'Too late' })).status, 409);
  assert.equal((await donorA.delete(`/api/donations/${draftId}`)).status, 409);

  // Deleting a draft removes it and its items.
  const draft2 = await donorA.post('/api/donations').send(donationPayload({ saveAsDraft: true }));
  const draft2Id = draft2.body.data.donation.id;
  const del = await donorA.delete(`/api/donations/${draft2Id}`);
  assert.equal(del.status, 200);
  assert.equal((await donorA.get(`/api/donations/${draft2Id}`)).status, 404);
  assert.equal(await ClothingItem.countDocuments({ donation: draft2Id }), 0);

  // Submission validations: date too soon is rejected.
  const tooSoon = await donorA.post('/api/donations').send(donationPayload({ preferredPickupDate: futureDate(0) }));
  assert.equal(tooSoon.status, 422);

  // Unmatched NGO variable is used (silence unused warning).
  assert.ok(ngo.ngo._id);
});

test('AI scan works in labelled demo mode; scan references are validated and scoped to the donor', async () => {
  await makeVerifiedNgo({ name: 'Scan Test NGO', email: 'scan-ngo@test.org', city: 'Pune' });
  const { agent: donor } = await registerDonor({ email: 'scan@example.com' });
  const { agent: other } = await registerDonor({ email: 'scan-other@example.com' });

  const status = await api().get('/api/ai/status');
  assert.equal(status.status, 200);
  assert.equal(status.body.data.provider, 'demo');
  assert.equal(status.body.data.demo, true);

  // Demo scan of a file whose name hints at a winter jacket.
  const scanRes = await donor.post('/api/ai/scan-image').attach('image', PNG_BUFFER, { filename: 'navy-winter-jacket.png', contentType: 'image/png' });
  assert.equal(scanRes.status, 200, JSON.stringify(scanRes.body));
  const scan = scanRes.body.data.scan;
  assert.equal(scan.provider, 'demo');
  assert.equal(scan.isDemo, true);
  assert.equal(scan.status, 'success');
  assert.equal(scan.result.category, 'Winter Wear');
  assert.match(scan.result.type, /Jacket/i);
  assert.ok(scan.confidence > 0 && scan.confidence < 0.6, 'demo scan confidence must be low');
  assert.ok(scan.result.details.some((d) => /Demo mode/i.test(d)));
  assert.match(scanRes.body.message, /Demo scan/i);
  assert.ok(scanRes.body.data.image.url.startsWith('/uploads/'));

  // Unrecognised filename still returns a low-confidence, clearly-labelled guess (never pretends to know).
  const unknown = await donor.post('/api/ai/scan-image').attach('image', PNG_BUFFER, { filename: 'IMG_2041.png', contentType: 'image/png' });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.data.scan.result.category, 'Other');
  assert.match(unknown.body.data.scan.result.details[0], /Demo mode/i);

  // Rejecting unsupported file types.
  const badType = await donor.post('/api/ai/scan-image').attach('image', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
  assert.equal(badType.status, 400);

  // Guests / NGOs cannot use the scanner.
  assert.equal((await api().post('/api/ai/scan-image').attach('image', PNG_BUFFER, { filename: 'a.png', contentType: 'image/png' })).status, 401);

  // Donor attaches the scan to a donation — provider is persisted on the item.
  const payload = donationPayload();
  payload.items[0] = {
    category: "Women's Clothing",
    type: 'Kurta',
    size: 'M',
    quantity: 1,
    condition: 'Like New',
    color: 'Indigo',
    images: [],
    aiScan: { scanId: scan.id, provider: 'demo', category: "Women's Clothing", type: 'Kurta', color: 'Indigo', condition: 'Like New', confidence: 0.35, details: ['Reviewed by donor'], applied: true },
  };
  const created = await donor.post('/api/donations').send(payload);
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.donation.items[0].aiScan.provider, 'demo');
  assert.equal(created.body.data.donation.items[0].aiScan.applied, true);

  // Another donor cannot attach someone else's scan: it is not persisted for them.
  const theft = await other.post('/api/donations').send(payload);
  assert.equal(theft.status, 201);
  assert.equal(theft.body.data.donation.items[0].aiScan, null);
});

test('NGO rejection falls back to the next recommended NGO; admin can assign manually when no backup exists', async () => {
  // Two verified NGOs in Pune with identical requirements → both get recommendations.
  const ngoA = await makeVerifiedNgo({ name: 'Alpha Seva', email: 'alpha@test.org', city: 'Pune' });
  const ngoB = await makeVerifiedNgo({ name: 'Beta Seva', email: 'beta@test.org', city: 'Pune' });
  const { agent: donor } = await registerDonor({ email: 'fallback@example.com' });

  const createRes = await donor.post('/api/donations').send(donationPayload());
  assert.equal(createRes.status, 201, JSON.stringify(createRes.body));
  const donationId = createRes.body.data.donation.id;
  assert.equal(createRes.body.data.assigned, true);
  const firstNgoName = createRes.body.data.donation.ngo.orgName;
  const first = firstNgoName === 'Alpha Seva' ? ngoA : ngoB;
  const second = first === ngoA ? ngoB : ngoA;

  const matchesRes = await donor.get(`/api/donations/${donationId}/matches`);
  assert.equal(matchesRes.body.data.savedMatches.length, 2, 'both NGOs should be ranked as candidates');

  // First NGO declines → engine reassigns to the backup automatically.
  const firstAgent = await loginNgo(first.email);
  const reject1 = await firstAgent.post(`/api/ngo/donations/${donationId}/reject`).send({ reason: 'Our clothes bank is at full capacity this week.' });
  assert.equal(reject1.status, 200, JSON.stringify(reject1.body));
  assert.equal(reject1.body.data.rejected, true);
  assert.equal(reject1.body.data.reassigned, true);

  const afterFirst = await donor.get(`/api/donations/${donationId}`);
  assert.equal(afterFirst.body.data.donation.status, 'matched');
  assert.equal(afterFirst.body.data.donation.ngo.orgName, second.ngo.orgName);
  const history = afterFirst.body.data.donation.statusHistory.map((h) => h.status);
  assert.ok(history.includes('under_review'), 'decline should be recorded in history');
  assert.equal(history[history.length - 1], 'matched');

  // Second NGO declines → no backup → donation returns to manual review queue.
  const secondAgent = await loginNgo(second.email);
  const reject2 = await secondAgent.post(`/api/ngo/donations/${donationId}/reject`).send({ reason: 'We cannot arrange pickup in that area this month.' });
  assert.equal(reject2.status, 200, JSON.stringify(reject2.body));
  assert.equal(reject2.body.data.reassigned, false);
  const afterSecond = await donor.get(`/api/donations/${donationId}`);
  assert.equal(afterSecond.body.data.donation.status, 'under_review');
  assert.equal(afterSecond.body.data.donation.ngo, null);

  // Admin logs in and sees it in the matching queue, then assigns an NGO manually.
  const { ensureAdmin } = await import('../src/seed/seed.js');
  const { DEMO_CREDENTIALS } = await import('../src/seed/demoContent.js');
  await ensureAdmin();
  const adminAgent = newAgent();
  const adminLogin = await adminAgent.post('/api/auth/login').send({ email: DEMO_CREDENTIALS.admin.email, password: DEMO_CREDENTIALS.admin.password });
  assert.equal(adminLogin.status, 200, JSON.stringify(adminLogin.body));

  const queue = await adminAgent.get('/api/admin/matching');
  assert.equal(queue.status, 200);
  const detail = await adminAgent.get(`/api/admin/donations/${donationId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.donation.status, 'under_review');

  const assign = await adminAgent.post(`/api/admin/donations/${donationId}/assign`).send({ ngoId: String(ngoA.ngo._id), note: 'Both matched NGOs declined; assigning after phone confirmation.' });
  assert.equal(assign.status, 200, JSON.stringify(assign.body));
  const afterAssign = await donor.get(`/api/donations/${donationId}`);
  assert.equal(afterAssign.body.data.donation.status, 'matched');
  assert.equal(afterAssign.body.data.donation.ngo.orgName, 'Alpha Seva');
  assert.equal(afterAssign.body.data.donation.activeMatch.assignedBy, 'admin');
  assert.equal(afterAssign.body.data.donation.activeMatch.breakdown.length, 7);

  // Admin audit log recorded the manual assignment.
  const logs = await adminAgent.get('/api/admin/logs?limit=20');
  assert.equal(logs.status, 200);
  assert.ok(logs.body.data.logs.some((l) => /assign/i.test(l.action) || /assign/i.test(l.description)));
});

test('donations without any suitable NGO go to manual review; donor can cancel before acceptance', async () => {
  const ngo = await makeVerifiedNgo({ name: 'Only Womenswear NGO', email: 'only@test.org', city: 'Pune' });
  const { agent: donor } = await registerDonor({ email: 'review@example.com' });

  // Accessories/Umbrellas don't match any requirement and score below the recommendation floor.
  const unmatched = await donor.post('/api/donations').send(
    donationPayload({
      items: [{ category: 'Accessories', type: 'Umbrellas', size: 'One Size', quantity: 2, condition: 'Gently Used', images: [] }],
    }),
  );
  assert.equal(unmatched.status, 201, JSON.stringify(unmatched.body));
  assert.equal(unmatched.body.data.assigned, false);
  assert.equal(unmatched.body.data.donation.status, 'under_review');
  assert.equal(unmatched.body.data.donation.ngo, null);
  assert.ok(unmatched.body.data.donation.id);

  // Cancelling a donation that is still under review works and is final.
  const unmatchedId = unmatched.body.data.donation.id;
  const cancel = await donor.post(`/api/donations/${unmatchedId}/cancel`).send({ reason: 'Donating these at a local collection drive instead.' });
  assert.equal(cancel.status, 200, JSON.stringify(cancel.body));
  assert.equal(cancel.body.data.donation.status, 'cancelled');
  const again = await donor.post(`/api/donations/${unmatchedId}/cancel`).send({ reason: 'Again' });
  assert.equal(again.status, 409);

  // A matched donation can be cancelled by the donor while awaiting NGO acceptance; the NGO is notified.
  const matched = await donor.post('/api/donations').send(donationPayload());
  assert.equal(matched.status, 201);
  assert.equal(matched.body.data.assigned, true);
  const matchedId = matched.body.data.donation.id;
  const cancelMatched = await donor.post(`/api/donations/${matchedId}/cancel`).send({ reason: 'Items no longer available.' });
  assert.equal(cancelMatched.status, 200, JSON.stringify(cancelMatched.body));
  assert.equal(cancelMatched.body.data.donation.status, 'cancelled');

  const ngoAgent = await loginNgo(ngo.email);
  const ngoNotes = await ngoAgent.get('/api/notifications?limit=20');
  assert.equal(ngoNotes.status, 200);
  assert.ok(ngoNotes.body.data.notifications.some((n) => /cancelled by donor/i.test(n.title)));

  // The NGO can no longer accept the cancelled donation.
  const acceptCancelled = await ngoAgent.post(`/api/ngo/donations/${matchedId}/accept`).send({ pickupDate: futureDate(2), slot: '10:00 AM – 1:00 PM' });
  assert.equal(acceptCancelled.status, 404);

  // Donor's own list never exposes another donor's records.
  const { agent: other } = await registerDonor({ email: 'other-review@example.com' });
  assert.equal((await other.get(`/api/donations/${unmatchedId}`)).status, 404);
  assert.equal((await other.post(`/api/donations/${unmatchedId}/cancel`).send({})).status, 404);
  const otherList = await other.get('/api/donations');
  assert.equal(otherList.body.data.donations.length, 0);
});

test('chatbot works as a labelled offline guide for guests and uses real donor context when signed in', async () => {
  await makeVerifiedNgo({ name: 'Chat Test NGO', email: 'chat-ngo@test.org', city: 'Pune' });

  const guest = newAgent();
  const q1 = await guest.post('/api/ai/chat').send({ message: 'How does NGO matching work?' });
  assert.equal(q1.status, 200, JSON.stringify(q1.body));
  assert.equal(q1.body.data.provider, 'demo');
  assert.equal(q1.body.data.isDemo, true);
  assert.match(q1.body.data.reply, /rule-based/i);
  assert.match(q1.body.data.reply, /55/);
  assert.ok(q1.body.data.sessionId);
  assert.ok(Array.isArray(q1.body.data.suggestions) && q1.body.data.suggestions.length > 0);

  // Follow-up in the same session keeps history.
  const q2 = await guest.post('/api/ai/chat').send({ message: 'How do I pack my clothes for pickup?', sessionId: q1.body.data.sessionId });
  assert.equal(q2.status, 200);
  assert.equal(q2.body.data.sessionId, q1.body.data.sessionId);
  const hist = await guest.get(`/api/ai/chat/${q1.body.data.sessionId}`);
  assert.equal(hist.status, 200);
  assert.equal(hist.body.data.messages.length, 4);

  // Signed-in donor asking about their donations gets real status data (never invented).
  const { agent: donor } = await registerDonor({ email: 'chat-donor@example.com' });
  const created = await donor.post('/api/donations').send(donationPayload());
  const code = created.body.data.donation.code;
  assert.equal(created.body.data.donation.status, 'matched');

  const mine = await donor.post('/api/ai/chat').send({ message: 'What is the status of my donations?' });
  assert.equal(mine.status, 200, JSON.stringify(mine.body));
  assert.ok(mine.body.data.reply.includes(code), `reply should reference donation ${code}: ${mine.body.data.reply}`);
  assert.match(mine.body.data.reply, /Matched/i);

  // Empty messages are rejected by validation.
  const empty = await guest.post('/api/ai/chat').send({ message: '   ' });
  assert.equal(empty.status, 422);
});
