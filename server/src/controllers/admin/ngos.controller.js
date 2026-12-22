import fs from 'node:fs';
import { Ngo } from '../../models/Ngo.js';
import { NgoDocument } from '../../models/NgoDocument.js';
import { NgoRequirement } from '../../models/NgoRequirement.js';
import { Donation } from '../../models/Donation.js';
import { DistributionRecord } from '../../models/DistributionRecord.js';
import { NGO_STATUS, DONATION_STATUS, NGO_LOAD_STATUSES, NOTIFICATION_TYPES } from '../../config/constants.js';
import { asyncHandler, ok, buildMeta, parsePagination, escapeRegex } from '../../utils/response.js';
import { ApiError } from '../../utils/errors.js';
import { serializeNgoSelf, serializeDonation, serializeRequirement, serializeUserBrief } from '../../utils/serializers.js';
import { DONATION_POPULATE_WITH_DONOR } from '../../services/donationExtras.service.js';
import { logAdminAction } from '../../services/audit.service.js';
import { notifyUser } from '../../services/notification.service.js';
import { ngoDecisionEmail } from '../../services/email.service.js';
import { resolvePrivateDocument } from '../../services/storage.service.js';

function ownerIdOf(ngo) {
  return ngo.user?._id || ngo.user;
}

async function ngoStats(ngoIds) {
  const ids = Array.isArray(ngoIds) ? ngoIds : [ngoIds];
  const [reqRows, loadRows, recvRows, distRows, docRows] = await Promise.all([
    NgoRequirement.aggregate([
      { $match: { ngo: { $in: ids }, status: 'active' } },
      { $group: { _id: '$ngo', count: { $sum: 1 }, remaining: { $sum: { $max: [0, { $subtract: ['$quantityNeeded', '$quantityFulfilled'] }] } } } },
    ]),
    Donation.aggregate([
      { $match: { ngo: { $in: ids }, status: { $in: NGO_LOAD_STATUSES } } },
      { $group: { _id: '$ngo', count: { $sum: 1 } } },
    ]),
    Donation.aggregate([
      { $match: { ngo: { $in: ids }, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: '$ngo', receivedDonations: { $sum: 1 }, itemsReceived: { $sum: '$totalQuantity' } } },
    ]),
    DistributionRecord.aggregate([
      { $match: { ngo: { $in: ids } } },
      { $group: { _id: '$ngo', peopleReached: { $sum: '$beneficiaryCount' }, itemsDistributed: { $sum: '$totalQuantity' } } },
    ]),
    NgoDocument.aggregate([{ $match: { ngo: { $in: ids } } }, { $group: { _id: { ngo: '$ngo', status: '$status' }, count: { $sum: 1 } } }]),
  ]);
  const map = new Map();
  const get = (id) => {
    const key = String(id);
    if (!map.has(key)) {
      map.set(key, {
        activeRequirements: 0,
        itemsStillNeeded: 0,
        activeLoad: 0,
        receivedDonations: 0,
        itemsReceived: 0,
        peopleReached: 0,
        itemsDistributed: 0,
        documents: { total: 0, pending: 0, verified: 0, rejected: 0 },
      });
    }
    return map.get(key);
  };
  for (const r of reqRows) {
    const s = get(r._id);
    s.activeRequirements = r.count;
    s.itemsStillNeeded = r.remaining || 0;
  }
  for (const r of loadRows) get(r._id).activeLoad = r.count;
  for (const r of recvRows) {
    const s = get(r._id);
    s.receivedDonations = r.receivedDonations;
    s.itemsReceived = r.itemsReceived;
  }
  for (const r of distRows) {
    const s = get(r._id);
    s.peopleReached = r.peopleReached;
    s.itemsDistributed = r.itemsDistributed;
  }
  for (const d of docRows) {
    const s = get(d._id.ngo);
    s.documents.total += d.count;
    s.documents[d._id.status] = d.count;
  }
  return (id) => get(id);
}

export const listNgos = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 100 });
  const { status, search, city } = req.query;
  const filter = {};
  if (status && Object.values(NGO_STATUS).includes(status)) filter.status = status;
  if (city) filter['location.city'] = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ orgName: rx }, { regNumber: rx }, { email: rx }, { contactPerson: rx }, { 'location.city': rx }];
  }

  const [ngos, total, statusRows] = await Promise.all([
    Ngo.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Ngo.countDocuments(filter),
    Ngo.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  const statFor = await ngoStats(ngos.map((n) => n._id));

  const counts = { all: 0, pending: 0, verified: 0, rejected: 0, suspended: 0 };
  for (const row of statusRows) {
    counts[row._id] = row.count;
    counts.all += row.count;
  }

  const items = ngos.map((n) => ({
    id: String(n._id),
    orgName: n.orgName,
    slug: n.slug,
    regNumber: n.regNumber,
    regType: n.regType,
    contactPerson: n.contactPerson,
    email: n.email,
    phone: n.phone,
    city: n.location?.city || n.address?.city || '',
    state: n.location?.state || n.address?.state || '',
    status: n.status,
    statusReason: n.statusReason || '',
    verifiedAt: n.verifiedAt || null,
    reviewedAt: n.reviewedAt || null,
    acceptingDonations: n.acceptingDonations,
    capacity: n.capacity,
    createdAt: n.createdAt,
    isDemo: Boolean(n.isDemo),
    stats: statFor(n._id),
  }));

  return ok(res, { ngos: items, counts }, { meta: buildMeta(total, page, limit) });
});

export const getNgoDetail = asyncHandler(async (req, res) => {
  const ngo = await Ngo.findById(req.params.id).populate('documents').populate('user', 'name email phone lastLoginAt createdAt');
  if (!ngo) throw ApiError.notFound('NGO not found.');

  const statFor = await ngoStats(ngo._id);
  const [requirements, donations, effective, matchSummary] = await Promise.all([
    NgoRequirement.find({ ngo: ngo._id }).sort({ status: 1, urgency: -1, createdAt: -1 }),
    Donation.find({ ngo: ngo._id }).sort({ createdAt: -1 }).limit(8).populate(DONATION_POPULATE_WITH_DONOR),
    // Campaign load vs. distribution activity are already covered by stats; compute effective count here.
    Donation.countDocuments({ ngo: ngo._id, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } }),
    Donation.aggregate([
      { $match: { ngo: ngo._id, status: { $in: [DONATION_STATUS.PICKUP_SCHEDULED, DONATION_STATUS.PICKED_UP, DONATION_STATUS.IN_TRANSIT, DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: null, count: { $sum: 1 } } },
    ]),
  ]);

  return ok(res, {
    ngo: {
      ...serializeNgoSelf(ngo),
      isDemo: Boolean(ngo.isDemo),
      owner: ngo.user ? serializeUserBrief(ngo.user) : null,
      ownerLastLoginAt: ngo.user?.lastLoginAt || null,
      ownerJoinedAt: ngo.user?.createdAt || null,
    },
    stats: { ...statFor(ngo._id), completedDonations: effective, totalAccepted: matchSummary[0]?.count || 0 },
    requirements: requirements.map(serializeRequirement),
    donations: donations.map((d) => serializeDonation(d)),
  });
});

/** GET /api/admin/ngos/:id/documents/:docId — stream a private verification document. */
export const getNgoDocument = asyncHandler(async (req, res) => {
  const doc = await NgoDocument.findOne({ _id: req.params.docId, ngo: req.params.id });
  if (!doc) throw ApiError.notFound('Document not found.');
  const ngo = await Ngo.findById(req.params.id).select('orgName');

  await logAdminAction(req, {
    action: 'ngo.document.view',
    entityType: 'NgoDocument',
    entityId: doc._id,
    description: `Viewed verification document "${doc.title}" for ${ngo?.orgName || 'an NGO'}.`,
    metadata: { ngoId: String(req.params.id), documentType: doc.type },
  });

  const resolved = resolvePrivateDocument(doc);
  res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.fileName || 'document')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  if (resolved.type === 'redirect') return res.redirect(resolved.url);
  return fs.createReadStream(resolved.absolutePath).pipe(res);
});

/** PATCH /api/admin/ngos/:id/documents/:docId — mark a document verified or rejected. */
export const reviewNgoDocument = asyncHandler(async (req, res) => {
  const doc = await NgoDocument.findOneAndUpdate(
    { _id: req.params.docId, ngo: req.params.id },
    {
      $set: {
        status: req.body.status,
        reviewNote: req.body.reviewNote || '',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!doc) throw ApiError.notFound('Document not found.');

  await logAdminAction(req, {
    action: 'ngo.document.review',
    entityType: 'NgoDocument',
    entityId: doc._id,
    description: `Marked document "${doc.title}" as ${req.body.status}.`,
    metadata: { ngoId: String(req.params.id), status: req.body.status },
  });

  return ok(
    res,
    {
      document: {
        id: String(doc._id),
        type: doc.type,
        title: doc.title,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        size: doc.size,
        status: doc.status,
        reviewNote: doc.reviewNote,
        uploadedAt: doc.createdAt,
        reviewedAt: doc.reviewedAt,
      },
    },
    { message: `Document marked as ${req.body.status}.` },
  );
});

/* ------------------------------------------------------------------ */
/* Approve / reject / suspend / reactivate                             */
/* ------------------------------------------------------------------ */

export const approveNgo = asyncHandler(async (req, res) => {
  const ngo = await Ngo.findById(req.params.id);
  if (!ngo) throw ApiError.notFound('NGO not found.');
  if (ngo.status === NGO_STATUS.VERIFIED) throw ApiError.conflict('This NGO is already verified.', 'ALREADY_VERIFIED');
  const pendingDocs = await NgoDocument.countDocuments({ ngo: ngo._id, status: { $in: ['pending', 'rejected'] } });
  if (req.body?.verifyDocuments !== false) {
    await NgoDocument.updateMany({ ngo: ngo._id }, { $set: { status: 'verified', reviewedBy: req.user._id, reviewedAt: new Date(), reviewNote: '' } });
  }

  const previous = ngo.status;
  ngo.status = NGO_STATUS.VERIFIED;
  ngo.statusReason = '';
  ngo.verifiedAt = new Date();
  ngo.verifiedBy = req.user._id;
  ngo.reviewedAt = new Date();
  await ngo.save();

  await logAdminAction(req, {
    action: 'ngo.approve',
    entityType: 'Ngo',
    entityId: ngo._id,
    description: `Approved ${ngo.orgName} as a verified NGO.`,
    metadata: { previousStatus: previous, orgName: ngo.orgName, pendingDocsAtApproval: pendingDocs },
  });

  const mail = ngoDecisionEmail(ngo.orgName, true);
  await notifyUser(ownerIdOf(ngo), {
    type: NOTIFICATION_TYPES.NGO_VERIFICATION,
    title: 'Your organisation has been verified',
    message: `${ngo.orgName} is now a verified WearAgain NGO. You can publish clothing requirements and receive matched donations.`,
    link: '/ngo/overview',
    email: mail,
  });

  return ok(res, { id: String(ngo._id), status: ngo.status }, { message: `${ngo.orgName} is now a verified NGO. They have been notified by email and in-app.` });
});

export const rejectNgo = asyncHandler(async (req, res) => {
  const ngo = await Ngo.findById(req.params.id);
  if (!ngo) throw ApiError.notFound('NGO not found.');
  if (ngo.status === NGO_STATUS.VERIFIED) {
    throw ApiError.conflict('Verified NGOs cannot be rejected — suspend the organisation instead.', 'USE_SUSPEND');
  }
  if (ngo.status !== NGO_STATUS.PENDING) throw ApiError.conflict('Only pending applications can be rejected.', 'INVALID_STATE');

  ngo.status = NGO_STATUS.REJECTED;
  ngo.statusReason = req.body.reason;
  ngo.reviewedAt = new Date();
  await ngo.save();

  await logAdminAction(req, {
    action: 'ngo.reject',
    entityType: 'Ngo',
    entityId: ngo._id,
    description: `Rejected ${ngo.orgName}'s application — ${req.body.reason}`,
    metadata: { orgName: ngo.orgName, reason: req.body.reason },
  });

  const mail = ngoDecisionEmail(ngo.orgName, false, req.body.reason);
  await notifyUser(ownerIdOf(ngo), {
    type: NOTIFICATION_TYPES.NGO_VERIFICATION,
    title: 'Update on your organisation application',
    message: `Your application for ${ngo.orgName} was not approved. Reason: ${req.body.reason}. You can upload revised documents from your profile to request another review.`,
    link: '/ngo/profile',
    email: mail,
  });

  return ok(res, { id: String(ngo._id), status: ngo.status }, { message: `${ngo.orgName}'s application was rejected and the reason was shared with them.` });
});

export const suspendNgo = asyncHandler(async (req, res) => {
  const ngo = await Ngo.findById(req.params.id);
  if (!ngo) throw ApiError.notFound('NGO not found.');
  if (ngo.status !== NGO_STATUS.VERIFIED) throw ApiError.conflict('Only verified NGOs can be suspended.', 'INVALID_STATE');

  ngo.status = NGO_STATUS.SUSPENDED;
  ngo.statusReason = req.body.reason;
  ngo.reviewedAt = new Date();
  await ngo.save();

  await logAdminAction(req, {
    action: 'ngo.suspend',
    entityType: 'Ngo',
    entityId: ngo._id,
    description: `Suspended ${ngo.orgName} — ${req.body.reason}`,
    metadata: { orgName: ngo.orgName, reason: req.body.reason },
  });

  await notifyUser(ownerIdOf(ngo), {
    type: NOTIFICATION_TYPES.NGO_VERIFICATION,
    title: 'Your organisation account has been suspended',
    message: `${ngo.orgName} has been suspended and will not receive new donation matches. Reason: ${req.body.reason}. Contact WearAgain support for a review.`,
    link: '/ngo/profile',
    email: {
      subject: 'Your WearAgain organisation account has been suspended',
      text: `Hi ${ngo.orgName} team, your organisation has been suspended. Reason: ${req.body.reason}. Existing assigned donations remain visible to our team, who will coordinate with you. Contact support to request a review.`,
    },
  });

  return ok(res, { id: String(ngo._id), status: ngo.status }, { message: `${ngo.orgName} has been suspended. They are excluded from matching and notified.` });
});

export const reactivateNgo = asyncHandler(async (req, res) => {
  const ngo = await Ngo.findById(req.params.id);
  if (!ngo) throw ApiError.notFound('NGO not found.');
  if (ngo.status !== NGO_STATUS.SUSPENDED) throw ApiError.conflict('Only suspended NGOs can be reactivated.', 'INVALID_STATE');

  ngo.status = NGO_STATUS.VERIFIED;
  ngo.statusReason = '';
  ngo.reviewedAt = new Date();
  await ngo.save();

  await logAdminAction(req, {
    action: 'ngo.reactivate',
    entityType: 'Ngo',
    entityId: ngo._id,
    description: `Reactivated ${ngo.orgName}.`,
    metadata: { orgName: ngo.orgName },
  });

  await notifyUser(ownerIdOf(ngo), {
    type: NOTIFICATION_TYPES.NGO_VERIFICATION,
    title: 'Your organisation is active again',
    message: `${ngo.orgName} has been reinstated as a verified NGO. You can receive matched donations again.`,
    link: '/ngo/overview',
    email: { subject: 'Your WearAgain organisation account is active again', text: `Hi ${ngo.orgName} team, your organisation has been reinstated as a verified WearAgain NGO.` },
  });

  return ok(res, { id: String(ngo._id), status: ngo.status }, { message: `${ngo.orgName} has been reactivated as a verified NGO.` });
});
