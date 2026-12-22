/**
 * Creates the WearAgain demo dataset (flag `isDemo: true` on everything).
 * Shared by the "seed" CLI script and by the development auto-seed on first boot.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

import { env } from '../config/env.js';
import {
  ROLES,
  DONATION_STATUS,
  NGO_STATUS,
  NOTIFICATION_TYPES,
  CONDITIONS,
  findCity,
  DEFAULT_SETTINGS,
} from '../config/constants.js';
import { toCalendarDate } from '../utils/helpers.js';
import { MATCHING, SUPPORTED_CITIES } from '../config/constants.js';
import { evaluateNgo, rankNgosForDonation } from '../services/matching/engine.js';

import { User } from '../models/User.js';
import { Ngo } from '../models/Ngo.js';
import { NgoDocument } from '../models/NgoDocument.js';
import { NgoRequirement } from '../models/NgoRequirement.js';
import { Donation } from '../models/Donation.js';
import { ClothingItem } from '../models/ClothingItem.js';
import { DonationMatch } from '../models/DonationMatch.js';
import { Pickup } from '../models/Pickup.js';
import { Delivery } from '../models/Delivery.js';
import { DistributionRecord } from '../models/DistributionRecord.js';
import { Notification } from '../models/Notification.js';
import { ChatbotConversation } from '../models/ChatbotConversation.js';
import { AiScan } from '../models/AiScan.js';
import { AdminLog } from '../models/AdminLog.js';
import { Feedback } from '../models/Feedback.js';
import { Settings } from '../models/Settings.js';
import {
  DEMO_CREDENTIALS,
  DEMO_DONORS,
  DEMO_NGOS,
  DEMO_DONATIONS,
  DEMO_STANDALONE_DISTRIBUTIONS,
  DEMO_SCANS,
  DEMO_FEEDBACK,
  DEMO_BROADCAST,
} from './demoContent.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const now = () => new Date();
const ago = (ms) => new Date(Date.now() - ms);
const sum = (items) => items.reduce((s, i) => s + i.quantity, 0);
const pad2 = (n) => String(n).padStart(2, '0');

function dateLabel(date) {
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/* ------------------------------------------------------------------ */
/* Tiny demo PDF generator (for seeded NGO verification documents)     */
/* ------------------------------------------------------------------ */

function makeDemoPdf(lines) {
  const esc = (s) =>
    String(s)
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  const stream = lines
    .map((line, i) => `BT /F1 ${i === 0 ? 18 : 11} Tf 56 ${780 - i * 26} Td (${esc(line)}) Tj ET`)
    .join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

/** Unique suffix in the donation-code alphabet, derived from an index. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function codeSuffix(index) {
  let n = index + 17;
  let out = '';
  for (let i = 0; i < 4; i += 1) {
    out = CODE_ALPHABET[n % CODE_ALPHABET.length] + out;
    n = Math.floor(n / CODE_ALPHABET.length) + 11;
  }
  return out;
}
function donationCode(date, index) {
  const yymm = `${String(date.getFullYear()).slice(2)}${pad2(date.getMonth() + 1)}`;
  return `WA-${yymm}-${codeSuffix(index)}`;
}

function pickupAddressOf(donor) {
  const a = donor.addresses?.[0] || {};
  return {
    label: a.label || 'Home',
    line1: a.line1 || 'Address on file',
    line2: a.line2 || '',
    city: a.city || '',
    state: a.state || '',
    pincode: a.pincode || '',
  };
}

/* ------------------------------------------------------------------ */
/* Main demo seeding routine                                           */
/* ------------------------------------------------------------------ */

export async function seedDemoData(adminUser) {
  const admin = adminUser;
  const t0 = Date.now();

  /* ---------------- Settings ---------------- */
  await Settings.findOneAndUpdate(
    { key: 'platform' },
    {
      $setOnInsert: {
        key: 'platform',
        ...DEFAULT_SETTINGS,
        categories: DEFAULT_SETTINGS.categories.map((c) => ({ ...c, isDefault: true })),
        updatedBy: admin._id,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  /* ---------------- Password hashes (one per role) ---------------- */
  const [donorHash, ngoHash] = await Promise.all([bcrypt.hash(DEMO_CREDENTIALS.donor.password, 12), bcrypt.hash(DEMO_CREDENTIALS.ngo.password, 12)]);

  /* ---------------- Donors ---------------- */
  const donorDocs = DEMO_DONORS.map((d) => ({
    _id: new mongoose.Types.ObjectId(),
    name: d.name,
    email: d.email,
    passwordHash: donorHash,
    phone: d.phone,
    role: ROLES.DONOR,
    isActive: true,
    isDemo: true,
    addresses: d.addresses.map((a) => ({ ...a, _id: new mongoose.Types.ObjectId() })),
    createdAt: ago(d.joinedDaysAgo * DAY),
    updatedAt: ago((d.joinedDaysAgo - 3) * DAY),
    lastLoginAt: ago(2 * DAY),
  }));
  await User.insertMany(donorDocs);
  const donors = Object.fromEntries(DEMO_DONORS.map((d, i) => [d.key, donorDocs[i]]));

  /* ---------------- NGOs, owners, documents, requirements ---------------- */
  const ngos = {}; // key -> { ngo, owner, requirements }
  const documentReviewLogs = [];
  const approvals = [];

  for (const def of DEMO_NGOS) {
    const cityInfo = findCity(def.address.city, def.address.state) || {};
    const isVerified = def.status === NGO_STATUS.VERIFIED;
    const isPending = def.status === NGO_STATUS.PENDING;
    const isRejected = def.status === NGO_STATUS.REJECTED;
    const registeredAt = isVerified || isRejected ? ago(((def.verifiedDaysAgo || 20) + 9) * DAY) : ago((def.registeredDaysAgo || 2) * DAY);
    const verifiedAt = isVerified ? ago((def.verifiedDaysAgo || 30) * DAY) : undefined;
    const rejectedAt = isRejected ? ago((def.rejectedDaysAgo || 5) * DAY) : undefined;

    const ownerDoc = {
      _id: new mongoose.Types.ObjectId(),
      name: def.contactPerson,
      email: def.email,
      passwordHash: ngoHash,
      phone: def.phone,
      role: ROLES.NGO,
      isActive: true,
      isDemo: true,
      createdAt: registeredAt,
      updatedAt: registeredAt,
      lastLoginAt: ago(1.5 * DAY),
    };
    await User.create(ownerDoc);

    const ngoId = new mongoose.Types.ObjectId();
    const docSpecs = [
      { type: 'registration_certificate', title: 'Registration Certificate' },
      { type: 'pan_card', title: 'PAN Card of the Organisation' },
    ];
    if (!isRejected) docSpecs.push({ type: '80g_certificate', title: '80G Tax Exemption Certificate' });
    if (isPending) docSpecs.push({ type: 'address_proof', title: 'Address Proof of Registered Office' });

    const documentIds = [];
    for (let i = 0; i < docSpecs.length; i += 1) {
      const spec = docSpecs[i];
      const fileName = `seed-${def.slug}-${spec.type}.pdf`;
      const pdf = makeDemoPdf([
        'WearAgain - Demo Verification Document',
        `Organisation: ${def.orgName}`,
        `Document: ${spec.title}`,
        `Registration Number: ${def.regNumber}`,
        `City: ${def.address.city}, ${def.address.state}`,
        `Contact: ${def.contactPerson} (${def.email})`,
        '',
        'This is a sample document generated for the WearAgain demo dataset.',
        'It contains no real registration information.',
      ]);
      await fsp.mkdir(env.privateStorageDir, { recursive: true });
      await fsp.writeFile(path.join(env.privateStorageDir, fileName), pdf);

      let status = 'verified';
      let reviewNote = '';
      let reviewedAt;
      if (isPending) status = 'pending';
      if (isRejected) {
        status = spec.type === 'registration_certificate' ? 'rejected' : 'pending';
        reviewNote =
          spec.type === 'registration_certificate'
            ? 'Scan is blurred and the registration number is not legible. Please upload a clear copy.'
            : '';
        reviewedAt = rejectedAt;
      } else if (isVerified) {
        reviewedAt = verifiedAt;
      }

      const doc = await NgoDocument.create({
        _id: new mongoose.Types.ObjectId(),
        ngo: ngoId,
        uploadedBy: ownerDoc._id,
        type: spec.type,
        title: spec.title,
        fileName,
        mimeType: 'application/pdf',
        size: pdf.length,
        storage: 'local',
        filePath: fileName,
        status,
        reviewNote,
        reviewedBy: status === 'pending' ? undefined : admin._id,
        reviewedAt,
        createdAt: new Date(registeredAt.getTime() + i * 20 * 60 * 1000),
        updatedAt: reviewedAt || registeredAt,
      });
      documentIds.push(doc._id);
      if (isVerified) {
        documentReviewLogs.push({
          admin: admin._id,
          adminName: admin.name,
          action: 'ngo.document.review',
          entityType: 'NgoDocument',
          entityId: String(doc._id),
          description: `Marked document "${spec.title}" as verified for ${def.orgName}.`,
          metadata: { ngoId: String(ngoId), status: 'verified' },
          createdAt: verifiedAt,
        });
      }
    }

    const ngoDoc = await Ngo.create({
      _id: ngoId,
      user: ownerDoc._id,
      orgName: def.orgName,
      slug: def.slug,
      regNumber: def.regNumber,
      regType: def.regType,
      contactPerson: def.contactPerson,
      email: def.email,
      phone: def.phone,
      website: def.website || '',
      foundedYear: def.foundedYear,
      description: def.description,
      address: def.address,
      location: { city: def.address.city, state: def.address.state, lat: cityInfo.lat, lng: cityInfo.lng },
      focusAreas: def.focusAreas,
      serviceAreas: def.serviceAreas,
      operatingDays: def.operatingDays,
      status: def.status,
      statusReason: def.statusReason || '',
      verifiedAt,
      verifiedBy: isVerified ? admin._id : undefined,
      reviewedAt: verifiedAt || rejectedAt,
      capacity: { maxOpenDonations: def.maxOpenDonations || 8 },
      acceptingDonations: !isRejected,
      documents: documentIds,
      isDemo: true,
      createdAt: registeredAt,
      updatedAt: rejectedAt || verifiedAt || registeredAt,
    });
    await Ngo.collection.updateOne({ _id: ngoId }, { $set: { createdAt: registeredAt } });

    const reqDocs = [];
    for (const r of def.requirements || []) {
      const req = await NgoRequirement.create({
        ngo: ngoId,
        category: r.category,
        itemType: r.itemType || '',
        sizes: r.sizes || [],
        quantityNeeded: r.quantityNeeded,
        quantityFulfilled: r.quantityFulfilled || 0,
        urgency: r.urgency || 'medium',
        description: r.description || '',
        status: r.status || (r.quantityFulfilled >= r.quantityNeeded ? 'fulfilled' : 'active'),
        createdBy: ownerDoc._id,
        isDemo: true,
        createdAt: new Date(registeredAt.getTime() + (isVerified ? (def.verifiedDaysAgo || 30) * DAY * 0.7 : DAY)),
      });
      reqDocs.push(req);
    }

    ngos[def.key] = { ngo: ngoDoc, owner: ownerDoc, requirements: reqDocs, def };

    if (isVerified) {
      approvals.push({
        admin: admin._id,
        adminName: admin.name,
        action: 'ngo.approve',
        entityType: 'Ngo',
        entityId: String(ngoId),
        description: `Approved NGO registration for ${def.orgName} (${def.address.city}).`,
        metadata: { orgName: def.orgName, city: def.address.city },
        createdAt: verifiedAt,
      });
    }
    if (isRejected) {
      approvals.push({
        admin: admin._id,
        adminName: admin.name,
        action: 'ngo.reject',
        entityType: 'Ngo',
        entityId: String(ngoId),
        description: `Rejected NGO registration for ${def.orgName}: ${def.statusReason}`,
        metadata: { orgName: def.orgName },
        createdAt: rejectedAt,
      });
    }
  }

  /* ---------------- AI scans (demo provider) ---------------- */
  const scansByKey = {};
  const scanDocs = DEMO_SCANS.map((s) => {
    const at = ago((s.daysAgo || 0) * DAY);
    return {
      _id: new mongoose.Types.ObjectId(),
      user: donors[s.user]._id,
      scanType: 'clothing',
      provider: 'demo',
      model: 'demo-filename-heuristic',
      status: s.status,
      isDemo: true,
      imageUrl: '',
      imageMeta: s.imageMeta,
      result: s.result || {},
      error: s.error || '',
      durationMs: s.durationMs || 30,
      createdAt: at,
      updatedAt: at,
    };
  });
  await AiScan.insertMany(scanDocs);
  DEMO_SCANS.forEach((s, i) => {
    scansByKey[s.key] = scanDocs[i];
  });

  /* ---------------- Donations ---------------- */
  const notifications = [];
  const adminLogs = [...approvals, ...documentReviewLogs];
  const conversationId = new mongoose.Types.ObjectId();
  let donationIndex = 0;
  const ngoLoad = {}; // key -> active donations count
  const LOAD_STATUSES = [DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED];

  const pushNotification = (data) => notifications.push(data);

  function buildItemDocs(def, donationId, donorId, createdAt) {
    return def.items.map((it) => {
      const scan = it.scan ? scansByKey[it.scan] : null;
      const base = {
        _id: new mongoose.Types.ObjectId(),
        donation: donationId,
        owner: donorId,
        category: it.category,
        type: it.type,
        size: it.size,
        quantity: it.quantity,
        condition: it.condition,
        color: it.color || '',
        description: it.description || '',
        images: [],
        donorConfirmed: true,
      };
      if (scan && scan.status === 'success') {
        base.aiScan = {
          scanId: scan._id,
          provider: 'demo',
          category: scan.result.category,
          type: scan.result.type,
          color: scan.result.color,
          condition: scan.result.condition,
          confidence: scan.result.confidence,
          details: scan.result.details,
          applied: true,
        };
      }
      return base;
    });
  }

  async function createMatch(donation, ngoKey, itemsPlain, createdAt, { status, acceptedAt, loadBefore }) {
    const entry = ngos[ngoKey];
    const { ngo, requirements, owner } = entry;
    const ev = evaluateNgo({
      items: itemsPlain,
      pickupAddress: donation.pickupAddress,
      ngo,
      requirements: requirements.filter((r) => r.status === 'active'),
      activeLoad: loadBefore,
      maxOpen: ngo.capacity.maxOpenDonations,
    });
    const city = ngo.location?.city || '';
    const match = await DonationMatch.create({
      donation: donation._id,
      ngo: ngo._id,
      score: ev.score,
      band: ev.band,
      breakdown: ev.breakdown,
      reasons: ev.reasons,
      requirements: ev.requirementIds,
      method: MATCHING.version,
      status,
      assignedBy: 'system',
      acceptedAt,
      snapshot: { ngoName: ngo.orgName, ngoCity: city, requiredSummary: ev.reasons?.[0] || '' },
      createdAt,
      updatedAt: acceptedAt || createdAt,
    });
    return { match, ev, entry };
  }

  for (const def of DEMO_DONATIONS) {
    const donor = donors[def.donor];
    const address = pickupAddressOf(donor);
    const totalQuantity = sum(def.items);
    const itemCount = def.items.length;
    const isDraft = def.status === DONATION_STATUS.DRAFT;

    let createdAt;
    if (def.hoursAgo != null) createdAt = ago(def.hoursAgo * HOUR);
    else if (def.createdHoursAgo != null) createdAt = ago(def.createdHoursAgo * HOUR);
    else createdAt = ago((def.daysAgo + 0.08) * DAY);

    const submittedAt = isDraft ? null : createdAt;
    const preferredPickupDate = toCalendarDate(now().getTime() + (def.pickupInDays ?? 5) * DAY);
    const code = donationCode(createdAt, donationIndex);
    donationIndex += 1;

    const donationId = new mongoose.Types.ObjectId();
    const itemDocs = buildItemDocs(def, donationId, donor._id, createdAt);
    const itemsPlain = itemDocs.map((i) => ({ category: i.category, type: i.type, size: i.size, quantity: i.quantity, condition: i.condition }));

    const history = [];
    const fields = {
      ngo: null,
      activeMatch: null,
      submittedAt,
      matchedAt: null,
      pickupScheduledAt: null,
      pickedUpAt: null,
      deliveredAt: null,
      completedAt: null,
    };
    let ngoKey = def.ngo || null;
    const isUnderReview = def.status === DONATION_STATUS.UNDER_REVIEW;
    const isClosedByAdmin = def.status === DONATION_STATUS.REJECTED || isUnderReview;
    if (isClosedByAdmin) ngoKey = null;

    const entry = ngoKey ? ngos[ngoKey] : null;
    const owner = entry?.owner || null;
    const loadBefore = ngoKey ? ngoLoad[ngoKey] || 0 : 0;

    if (def.status === DONATION_STATUS.SUBMITTED || def.status === DONATION_STATUS.UNDER_REVIEW) {
      // Submitted — only used as an intermediate step for admin-closed donations.
    }

    /* ---------- Build state machine ---------- */
    if (!isDraft) {
      history.push({ status: DONATION_STATUS.SUBMITTED, at: submittedAt, by: donor._id, byRole: 'donor', note: 'Donation submitted by donor.' });
    }

    if (isDraft) {
      // Nothing else to do.
    } else if (isClosedByAdmin) {
      const submittedPlus = new Date(submittedAt.getTime() + 20 * 60 * 1000);
      history.push({
        status: DONATION_STATUS.UNDER_REVIEW,
        at: submittedPlus,
        byRole: 'system',
        note: 'No verified NGO met the auto-assign threshold — queued for the WearAgain team review.',
      });
      if (def.status === DONATION_STATUS.UNDER_REVIEW) {
        fields.adminNotes = '';
      }
    } else if (def.status === DONATION_STATUS.CANCELLED) {
      const cancelledAt = ago((def.cancelledDaysAgo || 1) * DAY);
      history.push({ status: DONATION_STATUS.CANCELLED, at: cancelledAt, by: donor._id, byRole: 'donor', note: def.cancellationReason });
      fields.cancellation = { reason: def.cancellationReason, by: 'donor', at: cancelledAt };
    } else {
      /* Matched to an NGO */
      const matchedAt = new Date(Math.min(submittedAt.getTime() + 22 * 60 * 1000, Date.now() - 5 * 60 * 1000));
      fields.matchedAt = matchedAt;
      fields.ngo = entry.ngo._id;

      const needsAcceptance = def.status === DONATION_STATUS.MATCHED;
      let matchAcceptedAt = null;
      if (!needsAcceptance) {
        matchAcceptedAt = new Date(matchedAt.getTime() + (def.acceptedHoursAfterMatch || 4) * HOUR);
      }

      const { match, ev } = await createMatch(
        { _id: donationId, pickupAddress: address, code },
        ngoKey,
        itemsPlain,
        matchedAt,
        { status: needsAcceptance ? (def.infoRequested ? 'info_requested' : 'awaiting_acceptance') : 'accepted', acceptedAt: matchAcceptedAt, loadBefore },
      );
      fields.activeMatch = match._id;

      history.push({
        status: DONATION_STATUS.MATCHED,
        at: matchedAt,
        byRole: 'system',
        note: `Rule-based matching assigned ${entry.ngo.orgName} automatically (score ${ev.score}/100).`,
      });
      pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.NGO_MATCHED, title: `Your donation was matched with ${entry.ngo.orgName}`, message: `${entry.ngo.orgName} in ${entry.ngo.location.city} has been matched to donation ${code}. They will review it and confirm a pickup slot soon.`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: matchedAt });

      if (needsAcceptance) {
        if (def.infoRequested) {
          const infoAt = ago(5 * HOUR);
          match.infoRequest = {
            message:
              'Hello! Before we confirm the pickup, could you let us know if the sandals have intact buckles and whether the t-shirts are free of stains? Our volunteer will carry an extra bag for the sandals.',
            requestedAt: infoAt,
            requestedBy: owner._id,
            response: '',
          };
          await DonationMatch.collection.updateOne({ _id: match._id }, { $set: { infoRequest: match.infoRequest, status: 'info_requested', updatedAt: infoAt } });
          pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.INFO_REQUESTED, title: `${entry.ngo.orgName} has a question about ${code}`, message: match.infoRequest.message, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: infoAt });
        } else {
          pushNotification({ user: owner._id, type: NOTIFICATION_TYPES.NGO_MATCHED, title: 'New donation matched to your organisation', message: `${code} (${totalQuantity} items) is waiting for your review.`, link: '/ngo/incoming', meta: { donationId: String(donationId), code }, at: matchedAt });
        }
      } else {
        /* Accepted → pickup scheduled */
        const acceptedAt = matchAcceptedAt;
        const scheduledPickupDate = def.pickupInDays != null ? toCalendarDate(now().getTime() + def.pickupInDays * DAY) : null;

        let pickupCompletedAt = null;
        if (def.pickupInDays != null) {
          // Future pickup
          fields.pickupScheduledAt = acceptedAt;
          history.push({
            status: DONATION_STATUS.PICKUP_SCHEDULED,
            at: acceptedAt,
            by: owner._id,
            byRole: 'ngo',
            note: `${entry.ngo.orgName} accepted the donation and scheduled pickup for ${dateLabel(scheduledPickupDate)}, ${def.slot}.`,
          });
          await Pickup.create({
            donation: donationId,
            ngo: entry.ngo._id,
            donor: donor._id,
            scheduledDate: scheduledPickupDate,
            slot: def.slot,
            addressSnapshot: address,
            contactName: donor.name,
            contactPhone: donor.phone,
            instructions: 'Please call on arrival. Ring the doorbell twice.',
            status: 'scheduled',
            history: [{ status: 'scheduled', at: acceptedAt, by: owner._id, byRole: 'ngo', note: 'Pickup scheduled after accepting the donation.' }],
            isDemo: true,
            createdAt: acceptedAt,
            updatedAt: acceptedAt,
          });
          pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.PICKUP_CONFIRMED, title: `Pickup confirmed with ${entry.ngo.orgName}`, message: `Pickup for donation ${code} is scheduled on ${dateLabel(scheduledPickupDate)} (${def.slot}).`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: acceptedAt });
          pushNotification({ user: owner._id, type: NOTIFICATION_TYPES.PICKUP_CONFIRMED, title: `Pickup scheduled for ${code}`, message: `You accepted donation ${code}. Pickup is scheduled on ${dateLabel(scheduledPickupDate)} (${def.slot}).`, link: '/ngo/pickups', meta: { donationId: String(donationId), code }, at: acceptedAt });
        } else {
          // Past pickup
          if (def.hoursAgo != null) pickupCompletedAt = ago(def.pickupHoursAgo != null ? def.pickupHoursAgo * HOUR : def.hoursAgo * HOUR);
          else pickupCompletedAt = ago((def.pickupDaysAgo != null ? def.pickupDaysAgo : def.daysAgo - 2) * DAY);

          const pickupScheduledDate = toCalendarDate(pickupCompletedAt.getTime() - 0.6 * DAY);
          const pickupScheduledAt = new Date(Math.min(acceptedAt.getTime(), pickupScheduledDate.getTime() - 12 * HOUR));
          fields.pickupScheduledAt = pickupScheduledAt;
          history.push({
            status: DONATION_STATUS.PICKUP_SCHEDULED,
            at: pickupScheduledAt,
            by: owner._id,
            byRole: 'ngo',
            note: `${entry.ngo.orgName} accepted the donation and scheduled pickup for ${dateLabel(pickupScheduledDate)}, ${def.slot}.`,
          });
          const pickup = await Pickup.create({
            donation: donationId,
            ngo: entry.ngo._id,
            donor: donor._id,
            scheduledDate: pickupScheduledDate,
            slot: def.slot,
            addressSnapshot: address,
            contactName: donor.name,
            contactPhone: donor.phone,
            instructions: 'Please call on arrival. Ring the doorbell twice.',
            status: 'completed',
            completedAt: pickupCompletedAt,
            completedBy: owner._id,
            collectedQuantity: totalQuantity,
            notes: '',
            history: [
              { status: 'scheduled', at: pickupScheduledAt, by: owner._id, byRole: 'ngo', note: 'Pickup scheduled after accepting the donation.' },
              { status: 'completed', at: pickupCompletedAt, by: owner._id, byRole: 'ngo', note: 'Items collected from the donor.' },
            ],
            isDemo: true,
            createdAt: pickupScheduledAt,
            updatedAt: pickupCompletedAt,
          });

          fields.pickedUpAt = pickupCompletedAt;
          history.push({
            status: DONATION_STATUS.PICKED_UP,
            at: pickupCompletedAt,
            by: owner._id,
            byRole: 'ngo',
            note: `${entry.ngo.orgName} collected ${totalQuantity} item${totalQuantity === 1 ? '' : 's'} from the donor.`,
          });
          pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.PICKUP_CONFIRMED, title: `Pickup confirmed with ${entry.ngo.orgName}`, message: `Pickup for donation ${code} was scheduled on ${dateLabel(pickupScheduledDate)} (${def.slot}).`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: pickupScheduledAt });
          pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.PICKUP_UPDATED, title: 'Your clothes have been picked up', message: `${entry.ngo.orgName} collected your donation ${code}. It will be marked in transit when dispatched to their centre, then delivered and completed.`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: pickupCompletedAt });

          if ([DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED].includes(def.status)) {
            let dispatchedAt;
            if (def.status === DONATION_STATUS.IN_TRANSIT) {
              dispatchedAt = ago((def.dispatchHoursAgo || 18) * HOUR);
            } else {
              dispatchedAt = new Date(pickupCompletedAt.getTime() + (def.dispatchHoursAfterPickup || 20) * HOUR);
              if (dispatchedAt.getTime() > Date.now() - HOUR) dispatchedAt = new Date(pickupCompletedAt.getTime() + 0.25 * (Date.now() - pickupCompletedAt.getTime()));
            }
            fields.deliveredAt = null;
            history.push({ status: DONATION_STATUS.IN_TRANSIT, at: dispatchedAt, by: owner._id, byRole: 'ngo', note: `Items are in transit to ${entry.ngo.orgName}.` });
            pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DELIVERY_UPDATE, title: 'Your donation is in transit', message: `Donation ${code} is on its way to ${entry.ngo.orgName}. We'll let you know as soon as it is delivered.`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: dispatchedAt });

            let deliveredAt = null;
            if (def.status === DONATION_STATUS.DELIVERED || def.status === DONATION_STATUS.COMPLETED) {
              if (def.status === DONATION_STATUS.DELIVERED) {
                deliveredAt = ago((def.deliverHoursAgo || 22) * HOUR);
              } else {
                deliveredAt = new Date(dispatchedAt.getTime() + 22 * HOUR);
                const latestAllowed = Date.now() - 20 * HOUR;
                if (deliveredAt.getTime() > latestAllowed) deliveredAt = new Date(Math.max(dispatchedAt.getTime() + 2 * HOUR, latestAllowed));
              }
              fields.deliveredAt = deliveredAt;
              history.push({ status: DONATION_STATUS.DELIVERED, at: deliveredAt, by: owner._id, byRole: 'ngo', note: `Delivered to ${entry.ngo.orgName} and received by the centre store keeper.` });
              pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DELIVERY_UPDATE, title: 'Your donation has been delivered', message: `Donation ${code} has reached ${entry.ngo.orgName}. They will now confirm the final receipt and complete your donation.`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: deliveredAt });
            }

            let completedAt = null;
            if (def.status === DONATION_STATUS.COMPLETED) {
              completedAt = new Date(fields.deliveredAt.getTime() + 14 * HOUR);
              if (completedAt.getTime() > Date.now() - 4 * HOUR) completedAt = new Date(fields.deliveredAt.getTime() + 0.4 * (Date.now() - fields.deliveredAt.getTime()));
              fields.completedAt = completedAt;
              history.push({ status: DONATION_STATUS.COMPLETED, at: completedAt, by: owner._id, byRole: 'ngo', note: `${entry.ngo.orgName} confirmed receipt and completed the donation.` });
              pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DONATION_COMPLETED, title: `Donation ${code} is complete — thank you!`, message: `Your ${totalQuantity} item${totalQuantity === 1 ? '' : 's'} have been received by ${entry.ngo.orgName} and recorded in their distribution log. You can see your updated impact in the dashboard.`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: completedAt });
            }

            const deliveryStatus = deliveredAt ? 'delivered' : 'in_transit';
            const deliveryId = new mongoose.Types.ObjectId();
            const deliveryHistory = [{ status: 'pending', at: pickupCompletedAt, by: owner._id, byRole: 'ngo', note: 'Collected from donor — awaiting dispatch to the NGO.' }, { status: 'in_transit', at: dispatchedAt, by: owner._id, byRole: 'ngo', note: 'Items dispatched towards the NGO centre.' }];
            if (deliveredAt) deliveryHistory.push({ status: 'delivered', at: deliveredAt, by: owner._id, byRole: 'ngo', note: 'Delivered and received at the NGO centre.' });
            await Delivery.create({
              _id: deliveryId,
              donation: donationId,
              pickup: pickup._id,
              ngo: entry.ngo._id,
              status: deliveryStatus,
              dispatchedAt,
              deliveredAt: deliveredAt || undefined,
              receivedBy: deliveredAt ? 'Centre store keeper' : '',
              receivedQuantity: deliveredAt ? totalQuantity : undefined,
              notes: deliveredAt ? 'All items received in good condition.' : '',
              history: deliveryHistory,
              createdAt: pickupCompletedAt,
              updatedAt: deliveredAt || dispatchedAt,
            });

            if (completedAt) {
              await DistributionRecord.create({
                ngo: entry.ngo._id,
                donation: donationId,
                items: def.items.map((it) => ({ category: it.category, type: it.type, size: it.size, quantity: it.quantity })),
                totalQuantity,
                distributionDate: new Date(Math.min(completedAt.getTime() + 8 * HOUR, Date.now() - 30 * 60 * 1000)),
                beneficiaryGroup: def.distribution?.beneficiaryGroup || 'Families at the NGO clothes bank',
                beneficiaryCount: def.distribution?.beneficiaryCount || Math.max(1, Math.round(totalQuantity * 0.9)),
                location: def.distribution?.location || entry.ngo.address.line1,
                notes: def.distribution?.notes || '',
                recordedBy: owner._id,
                isDemo: true,
                createdAt: new Date(Math.min(completedAt.getTime() + 8 * HOUR, Date.now() - 30 * 60 * 1000)),
              });
            }
          }
        }
      }

      if (ngoKey && LOAD_STATUSES.includes(def.status)) ngoLoad[ngoKey] = loadBefore + 1;
    }

    /* ---------- Donation-specific extras ---------- */
    if (def.status === DONATION_STATUS.UNDER_REVIEW) {
      const submittedPlus = new Date(submittedAt.getTime() + 20 * 60 * 1000);
      pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DONATION_SUBMITTED, title: `Donation ${code} is being reviewed`, message: 'Thanks for your patience — our team is reviewing your donation to find the right NGO. You will be notified as soon as it is matched.', link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: submittedPlus });
      pushNotification({ user: admin._id, type: NOTIFICATION_TYPES.DONATION_SUBMITTED, title: 'Donation needs manual matching', message: `${code} submitted in ${address.city} needs a manual NGO match. Please review it in Donation Matching.`, link: '/admin/matching', meta: { donationId: String(donationId), code }, at: submittedPlus });
    }
    if (def.status === DONATION_STATUS.CANCELLED) {
      pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DONATION_CANCELLED, title: `Donation ${code} cancelled`, message: `Your donation was cancelled. Reason: ${def.cancellationReason}`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: fields.cancellation.at });
    }
    if (def.status === DONATION_STATUS.REJECTED) {
      const rejectedAt = ago((def.rejectedDaysAgo || 1) * DAY);
      fields.rejectionReason = def.rejectionReason;
      history.push({ status: DONATION_STATUS.REJECTED, at: rejectedAt, by: admin._id, byRole: 'admin', note: def.rejectionReason });
      pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DONATION_REJECTED, title: `Donation ${code} was not accepted`, message: def.rejectionReason, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: rejectedAt });
      adminLogs.push({ admin: admin._id, adminName: admin.name, action: 'donation.reject', entityType: 'Donation', entityId: String(donationId), description: `Rejected donation ${code} after manual review.`, metadata: { code }, createdAt: rejectedAt });
    }
    if (def.status === DONATION_STATUS.MATCHED && def.ngo && !def.infoRequested) {
      // Nothing extra — the NGO owner was already notified above.
    }
    if (submittedAt && def.status !== DONATION_STATUS.CANCELLED) {
      pushNotification({ user: donor._id, type: NOTIFICATION_TYPES.DONATION_SUBMITTED, title: `Donation ${code} submitted`, message: `We received ${totalQuantity} item${totalQuantity === 1 ? '' : 's'} in ${itemCount} entr${itemCount === 1 ? 'y' : 'ies'}. NGO matching is running now.`, link: `/donor/donations/${donationId}`, meta: { donationId: String(donationId), code }, at: submittedAt });
    }

    /* ---------- Persist donation + items ---------- */
    const lastEvent = history.length ? history[history.length - 1].at : createdAt;
    const donationPayload = {
      _id: donationId,
      code,
      donor: donor._id,
      items: itemDocs.map((i) => i._id),
      totalQuantity,
      itemCount,
      pickupAddress: address,
      preferredPickupDate,
      preferredPickupSlot: def.slot,
      instructions: def.status === DONATION_STATUS.CANCELLED ? 'Gate code 4412. Please call before arriving.' : 'Gate code 4412. Please call before arriving.',
      status: def.status,
      statusHistory: history,
      ...fields,
      isDemo: true,
      createdAt,
      updatedAt: new Date(Math.max(createdAt.getTime(), lastEvent.getTime())),
    };
    await Donation.create(donationPayload);
    await ClothingItem.insertMany(itemDocs);
    await Donation.collection.updateOne(
      { _id: donationId },
      { $set: { createdAt, updatedAt: new Date(Math.max(createdAt.getTime(), lastEvent.getTime())) } },
    );

    /* ---------- Extra match recommendations for under-review donations ---------- */
    if (isUnderReview) {
      const candidateResult = await rankNgosForDonation({ _id: donationId, pickupAddress: address, totalQuantity, itemCount }, itemsPlain, {});
      for (const c of candidateResult.candidates.slice(0, 4)) {
        await DonationMatch.create({
          donation: donationId,
          ngo: c.ngo._id,
          score: c.score,
          band: c.band,
          breakdown: c.breakdown,
          reasons: c.reasons,
          requirements: c.requirementIds,
          method: MATCHING.version,
          status: 'recommended',
          assignedBy: 'none',
          snapshot: { ngoName: c.ngo.orgName, ngoCity: c.ngo.location?.city || '', requiredSummary: c.reasons?.[0] || '' },
          createdAt: new Date(submittedAt.getTime() + 20 * 60 * 1000),
        });
      }
    }
  }

  /* ---------------- Standalone distribution records ---------------- */
  for (const d of DEMO_STANDALONE_DISTRIBUTIONS) {
    const entry = ngos[d.ngo];
    await DistributionRecord.create({
      ngo: entry.ngo._id,
      donation: null,
      items: d.items,
      totalQuantity: sum(d.items),
      distributionDate: ago(d.daysAgo * DAY),
      beneficiaryGroup: d.beneficiaryGroup,
      beneficiaryCount: d.beneficiaryCount,
      location: d.location,
      notes: d.notes || '',
      recordedBy: entry.owner._id,
      isDemo: true,
      createdAt: ago(d.daysAgo * DAY),
    });
  }

  /* ---------------- Notifications ---------- */
  const nowMs = Date.now();
  const notificationDocs = notifications.map((n) => {
    const read = n.at.getTime() < nowMs - 2 * DAY;
    return {
      user: n.user,
      type: n.type,
      title: n.title.slice(0, 140),
      message: n.message.slice(0, 1000),
      link: n.link || '',
      meta: n.meta || {},
      readAt: read ? new Date(Math.max(n.at.getTime() + 30 * 60 * 1000, nowMs - 2 * DAY)) : null,
      isDemo: true,
      createdAt: n.at,
      updatedAt: n.at,
    };
  });

  // Verification notifications for NGO owners.
  for (const def of DEMO_NGOS) {
    const entry = ngos[def.key];
    if (def.status === NGO_STATUS.VERIFIED) {
      const at = ago((def.verifiedDaysAgo || 30) * DAY);
      notificationDocs.push({ user: entry.owner._id, type: NOTIFICATION_TYPES.NGO_VERIFICATION, title: 'Your organisation is verified', message: `${def.orgName} is now verified on WearAgain. Donations that fit your active requirements will be matched to you automatically.`, link: '/ngo/overview', meta: {}, readAt: new Date(at.getTime() + 2 * HOUR), isDemo: true, createdAt: at, updatedAt: at });
    } else if (def.status === NGO_STATUS.PENDING) {
      const at = ago((def.registeredDaysAgo || 1) * DAY);
      notificationDocs.push({ user: entry.owner._id, type: NOTIFICATION_TYPES.NGO_VERIFICATION, title: 'Registration submitted for review', message: 'Thank you for registering. Our team reviews verification documents within 2 working days. You can track the status from your profile page.', link: '/ngo/profile', meta: {}, readAt: null, isDemo: true, createdAt: at, updatedAt: at });
    } else {
      const at = ago((def.rejectedDaysAgo || 5) * DAY);
      notificationDocs.push({ user: entry.owner._id, type: NOTIFICATION_TYPES.NGO_VERIFICATION, title: 'Action needed on your registration', message: def.statusReason, link: '/ngo/profile', meta: {}, readAt: new Date(at.getTime() + 6 * HOUR), isDemo: true, createdAt: at, updatedAt: at });
    }
  }

  // One demo broadcast + copies in donor inboxes.
  const broadcastAt = ago(DEMO_BROADCAST.daysAgo * DAY);
  notificationDocs.push({ user: null, type: NOTIFICATION_TYPES.BROADCAST, title: DEMO_BROADCAST.title, message: DEMO_BROADCAST.message, link: '', meta: {}, isBroadcast: true, audience: DEMO_BROADCAST.audience, sentBy: admin._id, recipientCount: DEMO_BROADCAST.recipientKeys.length, isDemo: true, createdAt: broadcastAt, updatedAt: broadcastAt });
  DEMO_BROADCAST.recipientKeys.forEach((key, idx) => {
    notificationDocs.push({
      user: donors[key]._id,
      type: NOTIFICATION_TYPES.BROADCAST,
      title: DEMO_BROADCAST.title,
      message: DEMO_BROADCAST.message,
      link: '/donor/help',
      meta: { broadcast: true },
      readAt: idx === 0 ? null : new Date(broadcastAt.getTime() + 4 * HOUR),
      isDemo: true,
      createdAt: broadcastAt,
      updatedAt: broadcastAt,
    });
  });

  await Notification.insertMany(notificationDocs);

  /* ---------------- Chatbot conversation ---------------- */
  const convAt = ago(1 * DAY);
  await ChatbotConversation.create({
    _id: conversationId,
    user: donors.asha._id,
    sessionId: crypto.randomUUID(),
    title: 'How does NGO matching work?',
    provider: 'demo',
    isDemo: true,
    lastActivityAt: convAt,
    messages: [
      { role: 'user', content: 'How does NGO matching work?', at: new Date(convAt.getTime() - 45000), provider: '' },
      {
        role: 'assistant',
        content:
          'WearAgain matches donations using a transparent, rule-based engine (not AI). Every verified NGO with an active requirement is scored out of 100 across seven criteria: clothing category (30 points), item type (10), size (8), condition (7), need and urgency (15), remaining capacity (10) and location (20).\n\nIf the best-scoring NGO reaches the auto-match threshold of 55, your donation is offered to them automatically. If no NGO reaches it, or the top NGO declines, our team steps in and matches it manually.',
        at: convAt,
        provider: 'demo',
      },
    ],
    createdAt: new Date(convAt.getTime() - 50000),
  });

  /* ---------------- Feedback ---------------- */
  for (const f of DEMO_FEEDBACK) {
    const isNgoAuthor = Boolean(f.ngo);
    const author = isNgoAuthor ? ngos[f.ngo].owner : donors[f.donor];
    const at = ago(f.daysAgo * DAY);
    await Feedback.create({
      user: author._id,
      role: isNgoAuthor ? ROLES.NGO : ROLES.DONOR,
      subject: f.subject,
      category: f.category,
      message: f.message,
      status: f.status,
      adminResponse: f.response
        ? { message: f.response.message, respondedBy: admin._id, respondedAt: ago(f.response.daysAgo * DAY) }
        : undefined,
      isDemo: true,
      createdAt: at,
      updatedAt: f.response ? ago(f.response.daysAgo * DAY) : at,
    });
  }

  /* ---------------- Admin logs ---------------- */
  const extraLogs = [
    { action: 'settings.update', entityType: 'Settings', description: 'Updated donation settings: auto-match threshold 55, minimum recommendation score 25, pickup window 1–30 days.', metadata: { autoMatchThreshold: 55 }, at: ago(26 * DAY) },
    { action: 'settings.update', entityType: 'Settings', description: 'Updated support email and donation guidelines text.', metadata: { field: 'policies.donationGuidelines' }, at: ago(12 * DAY) },
    { action: 'category.update', entityType: 'Settings', description: 'Updated the description of the "Winter Wear" category ahead of the winter drive.', metadata: { slug: 'winter-wear' }, at: ago(9 * DAY) },
    { action: 'broadcast.send', entityType: 'Notification', description: `Sent broadcast "${DEMO_BROADCAST.title}" to ${DEMO_BROADCAST.recipientKeys.length} donors.`, metadata: { audience: 'donors', recipientCount: DEMO_BROADCAST.recipientKeys.length }, at: broadcastAt },
    { action: 'feedback.update', entityType: 'Feedback', description: 'Replied to a donor feedback thread about pickup reminders and marked it resolved.', metadata: { status: 'resolved' }, at: ago(18 * DAY) },
    { action: 'donation.match.rerun', entityType: 'Donation', description: 'Re-ran the rule-based matching engine for a donation waiting in the manual review queue.', metadata: {}, at: ago(3 * DAY) },
  ];
  await AdminLog.insertMany([
    ...adminLogs,
    ...extraLogs.map((l) => ({ admin: admin._id, adminName: admin.name, action: l.action, entityType: l.entityType, entityId: '', description: l.description, metadata: l.metadata || {}, ip: '127.0.0.1', userAgent: 'WearAgain seed', createdAt: l.at, updatedAt: l.at })),
  ]);

  return {
    donors: DEMO_DONORS.length,
    ngos: DEMO_NGOS.length,
    donations: DEMO_DONATIONS.length,
    distributions: DEMO_DONATIONS.filter((d) => d.status === DONATION_STATUS.COMPLETED).length + DEMO_STANDALONE_DISTRIBUTIONS.length,
    notifications: notificationDocs.length,
    scans: DEMO_SCANS.length,
    durationMs: Date.now() - t0,
  };
}

/** Remove every document from the collections the demo dataset touches (used by `seed --reset`). */
export async function wipeAllData() {
  const models = [
    User,
    Ngo,
    NgoDocument,
    NgoRequirement,
    Donation,
    ClothingItem,
    DonationMatch,
    Pickup,
    Delivery,
    DistributionRecord,
    Notification,
    ChatbotConversation,
    AiScan,
    AdminLog,
    Feedback,
    Settings,
  ];
  for (const Model of models) {
    // eslint-disable-next-line no-await-in-loop
    await Model.deleteMany({});
  }
}

/** Read a list of demo credentials for logging/README purposes. */
export function demoCredentials() {
  return DEMO_CREDENTIALS;
}

// Re-exported so the CLI can mention supported demo cities without importing constants separately.
export const DEMO_CITIES = SUPPORTED_CITIES.map((c) => c.city);
