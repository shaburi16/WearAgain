import { Donation } from '../../models/Donation.js';
import { ClothingItem } from '../../models/ClothingItem.js';
import { Ngo } from '../../models/Ngo.js';
import { NgoRequirement } from '../../models/NgoRequirement.js';
import { NgoDocument } from '../../models/NgoDocument.js';
import { DonationMatch } from '../../models/DonationMatch.js';
import { DistributionRecord } from '../../models/DistributionRecord.js';
import { User } from '../../models/User.js';
import { AiScan } from '../../models/AiScan.js';
import { ChatbotConversation } from '../../models/ChatbotConversation.js';
import { AdminLog } from '../../models/AdminLog.js';
import {
  ROLES,
  DONATION_STATUS,
  DONATION_STATUS_LABELS,
  NGO_STATUS,
  NGO_LOAD_STATUSES,
  MATCHING,
} from '../../config/constants.js';
import { asyncHandler, ok, buildMeta, parsePagination, escapeRegex } from '../../utils/response.js';
import { ApiError } from '../../utils/errors.js';
import { dateRange, lastNMonths, toCsv, round1 } from '../../utils/helpers.js';
import { serializeDonation, serializeMatch } from '../../utils/serializers.js';
import { DONATION_POPULATE_WITH_DONOR } from '../../services/donationExtras.service.js';
import { previewMatchesForDonation } from '../../services/matching/engine.js';
import { aiStatus } from '../../services/ai/gemini.client.js';
import { getSettings } from '../../services/settings.service.js';

/* ------------------------------------------------------------------ */
/* Matching overview                                                   */
/* ------------------------------------------------------------------ */

export const getMatchingOverview = asyncHandler(async (_req, res) => {
  const settings = await getSettings();
  const [queue, awaiting, decisions, matchRows] = await Promise.all([
    Donation.find({ status: { $in: [DONATION_STATUS.SUBMITTED, DONATION_STATUS.UNDER_REVIEW] } })
      .sort({ submittedAt: 1, createdAt: 1 })
      .limit(10)
      .populate(DONATION_POPULATE_WITH_DONOR),
    DonationMatch.find({ status: { $in: ['awaiting_acceptance', 'info_requested'] } })
      .sort({ updatedAt: -1 })
      .limit(12)
      .populate('ngo', 'orgName slug location')
      .populate({ path: 'donation', select: 'code totalQuantity status donor ngo createdAt updatedAt pickupAddress', populate: [{ path: 'donor', select: 'name email phone' }] }),
    DonationMatch.find({ status: { $in: ['accepted', 'rejected', 'overridden', 'withdrawn'] } })
      .sort({ updatedAt: -1 })
      .limit(10)
      .populate('ngo', 'orgName slug location')
      .populate({ path: 'donation', select: 'code totalQuantity status donor', populate: [{ path: 'donor', select: 'name' }] }),
    DonationMatch.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, avgScore: { $avg: '$score' } } }]),
  ]);

  // Preview candidates for the manual queue so admins can see the rule-based scores before assigning.
  const queueItems = [];
  for (const donation of queue) {
    let topCandidates = [];
    try {
      // eslint-disable-next-line no-await-in-loop
      const previews = await previewMatchesForDonation(donation, donation.items);
      topCandidates = previews.slice(0, 3).map((p) => ({
        ngo: { id: String(p.ngo._id), orgName: p.ngo.orgName, city: p.ngo.location?.city || p.ngo.address?.city || '' },
        score: p.score,
        band: p.band,
        reasons: p.reasons.slice(0, 2),
      }));
    } catch {
      topCandidates = [];
    }
    queueItems.push({
      donation: serializeDonation(donation),
      topCandidates,
      meetsThreshold: Boolean(topCandidates[0] && topCandidates[0].score >= settings.donation.autoMatchThreshold),
    });
  }

  const byStatus = {};
  let weighted = 0;
  let scored = 0;
  for (const row of matchRows) {
    byStatus[row._id] = row.count;
    weighted += (row.avgScore || 0) * row.count;
    scored += row.count;
  }
  const accepted = byStatus.accepted || 0;
  const rejected = byStatus.rejected || 0;

  return ok(res, {
    summary: {
      manualQueue: await Donation.countDocuments({ status: { $in: [DONATION_STATUS.SUBMITTED, DONATION_STATUS.UNDER_REVIEW] } }),
      awaitingNgo: byStatus.awaiting_acceptance || 0,
      infoRequested: byStatus.info_requested || 0,
      accepted,
      rejected,
      overridden: byStatus.overridden || 0,
      acceptanceRate: accepted + rejected ? round1((accepted / (accepted + rejected)) * 100) : 0,
      avgScore: scored ? round1(weighted / scored) : 0,
    },
    queue: queueItems,
    awaiting: awaiting.map((m) => ({
      match: serializeMatch(m),
      donation: m.donation
        ? {
            id: String(m.donation._id),
            code: m.donation.code,
            totalQuantity: m.donation.totalQuantity,
            status: m.donation.status,
            donor: m.donation.donor ? { name: m.donation.donor.name, email: m.donation.donor.email } : null,
            city: m.donation.pickupAddress?.city || '',
          }
        : null,
    })),
    recentDecisions: decisions.map((m) => ({
      match: serializeMatch(m, { includeBreakdown: false }),
      donation: m.donation ? { id: String(m.donation._id), code: m.donation.code, totalQuantity: m.donation.totalQuantity, donorName: m.donation.donor?.name || '' } : null,
    })),
    matching: {
      type: 'rule-based',
      version: MATCHING.version,
      weights: MATCHING.weights,
      bands: MATCHING.bands,
      autoAssignThreshold: settings.donation.autoMatchThreshold,
      minRecommendationScore: settings.donation.minRecommendationScore,
    },
  });
});

/* ------------------------------------------------------------------ */
/* AI activity                                                         */
/* ------------------------------------------------------------------ */

export const getAiActivity = asyncHandler(async (_req, res) => {
  const [scanAgg, providerAgg, scans, chatAgg, recentConversations, topUsers] = await Promise.all([
    AiScan.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
          avgConfidence: { $avg: '$result.confidence' },
          avgDurationMs: { $avg: '$durationMs' },
          demo: { $sum: { $cond: ['$isDemo', 1, 0] } },
        },
      },
    ]),
    AiScan.aggregate([{ $group: { _id: { provider: '$provider', status: '$status' }, count: { $sum: 1 } } }]),
    AiScan.find({}).sort({ createdAt: -1 }).limit(25).populate('user', 'name email role'),
    ChatbotConversation.aggregate([
      { $unwind: '$messages' },
      { $group: { _id: { provider: '$provider', role: '$messages.role' }, count: { $sum: 1 } } },
    ]),
    ChatbotConversation.find({}).sort({ lastActivityAt: -1 }).limit(12).populate('user', 'name email role'),
    AiScan.aggregate([
      { $group: { _id: '$user', scans: { $sum: 1 } } },
      { $sort: { scans: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
      { $project: { scans: 1, name: '$user.name', email: '$user.email', role: '$user.role' } },
    ]),
  ]);

  const agg = scanAgg[0] || { total: 0, failed: 0, avgConfidence: 0, avgDurationMs: 0, demo: 0 };
  const providerCounts = {};
  for (const row of providerAgg) {
    if (!providerCounts[row._id.provider]) providerCounts[row._id.provider] = { success: 0, failed: 0, total: 0 };
    providerCounts[row._id.provider][row._id.status] = row.count;
    providerCounts[row._id.provider].total += row.count;
  }
  const messageCounts = { user: 0, assistant: 0 };
  for (const row of chatAgg) {
    if (row._id.role === 'user' || row._id.role === 'assistant') messageCounts[row._id.role] += row.count;
  }

  const [conversationCount, chatProviders] = await Promise.all([
    ChatbotConversation.countDocuments({}),
    ChatbotConversation.aggregate([{ $group: { _id: '$provider', count: { $sum: 1 } } }]),
  ]);

  const status = aiStatus();

  return ok(res, {
    currentProvider: {
      provider: status.provider,
      model: status.model,
      label: status.label,
      geminiConfigured: status.geminiConfigured,
    },
    scans: {
      summary: {
        total: agg.total,
        failed: agg.failed,
        successful: agg.total - agg.failed,
        successRate: agg.total ? round1(((agg.total - agg.failed) / agg.total) * 100) : 0,
        demoScans: agg.demo,
        liveScans: agg.total - agg.demo,
        avgConfidence: agg.avgConfidence ? round1(agg.avgConfidence * 100) / 100 : 0,
        avgDurationMs: Math.round(agg.avgDurationMs || 0),
        byProvider: providerCounts,
      },
      recent: scans.map((s) => ({
        id: String(s._id),
        provider: s.provider,
        model: s.model || '',
        status: s.status,
        isDemo: Boolean(s.isDemo),
        confidence: s.result?.confidence || 0,
        predicted: { category: s.result?.category || '', type: s.result?.type || '', color: s.result?.color || '', condition: s.result?.condition || '' },
        details: s.result?.details || [],
        error: s.error || '',
        durationMs: s.durationMs || 0,
        imageUrl: s.imageUrl || '',
        createdAt: s.createdAt,
        user: s.user ? { name: s.user.name, email: s.user.email, role: s.user.role } : null,
      })),
      topUsers: topUsers.map((u) => ({ name: u.name || 'Deleted user', email: u.email || '', role: u.role || '', scans: u.scans })),
    },
    chatbot: {
      conversations: conversationCount,
      messages: messageCounts.user + messageCounts.assistant,
      userMessages: messageCounts.user,
      byProvider: chatProviders.map((c) => ({ provider: c._id, conversations: c.count })),
      recent: recentConversations.map((c) => ({
        id: String(c._id),
        sessionId: c.sessionId,
        title: c.title,
        provider: c.provider,
        isDemo: Boolean(c.isDemo),
        messageCount: c.messages?.length || 0,
        lastActivityAt: c.lastActivityAt,
        user: c.user ? { name: c.user.name, email: c.user.email, role: c.user.role } : null,
        preview: (c.messages || []).slice(-2).map((m) => ({ role: m.role, content: m.content.slice(0, 140) })),
      })),
    },
  });
});

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

async function buildReport(type, from, to) {
  const range = dateRange(from, to);
  const rangeFilter = range ? { createdAt: range } : {};

  if (type === 'donations') {
    const donations = await Donation.find(rangeFilter)
      .sort({ createdAt: -1 })
      .limit(5000)
      .populate('donor', 'name email')
      .populate('ngo', 'orgName location')
      .select('code status totalQuantity itemCount pickupAddress donor ngo createdAt completedAt');
    const rows = donations.map((d) => ({
      code: d.code,
      donorName: d.donor?.name || '',
      donorEmail: d.donor?.email || '',
      ngoName: d.ngo?.orgName || '',
      status: DONATION_STATUS_LABELS[d.status] || d.status,
      statusKey: d.status,
      items: d.itemCount,
      quantity: d.totalQuantity,
      city: d.pickupAddress?.city || '',
      submittedAt: d.createdAt ? new Date(d.createdAt).toISOString().slice(0, 10) : '',
      completedAt: d.completedAt ? new Date(d.completedAt).toISOString().slice(0, 10) : '',
    }));
    return {
      title: 'Donations report',
      rows,
      columns: [
        { key: 'code', label: 'Donation code' },
        { key: 'donorName', label: 'Donor' },
        { key: 'donorEmail', label: 'Donor email' },
        { key: 'ngoName', label: 'Assigned NGO' },
        { key: 'status', label: 'Status' },
        { key: 'items', label: 'Item entries' },
        { key: 'quantity', label: 'Pieces' },
        { key: 'city', label: 'Pickup city' },
        { key: 'submittedAt', label: 'Submitted' },
        { key: 'completedAt', label: 'Completed' },
      ],
      summary: {
        donations: rows.length,
        pieces: rows.reduce((s, r) => s + r.quantity, 0),
        completed: rows.filter((r) => r.statusKey === 'completed').length,
      },
    };
  }

  if (type === 'ngos') {
    const ngos = await Ngo.find(range ? { createdAt: range } : {}).sort({ createdAt: -1 }).limit(2000);
    const ids = ngos.map((n) => n._id);
    const [recv, dist, reqs] = await Promise.all([
      Donation.aggregate([
        { $match: { ngo: { $in: ids }, status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
        { $group: { _id: '$ngo', donations: { $sum: 1 }, items: { $sum: '$totalQuantity' } } },
      ]),
      DistributionRecord.aggregate([{ $match: { ngo: { $in: ids } } }, { $group: { _id: '$ngo', people: { $sum: '$beneficiaryCount' }, items: { $sum: '$totalQuantity' } } }]),
      NgoRequirement.aggregate([{ $match: { ngo: { $in: ids }, status: 'active' } }, { $group: { _id: '$ngo', count: { $sum: 1 } } }]),
    ]);
    const recvMap = new Map(recv.map((r) => [String(r._id), r]));
    const distMap = new Map(dist.map((r) => [String(r._id), r]));
    const reqMap = new Map(reqs.map((r) => [String(r._id), r.count]));
    const rows = ngos.map((n) => ({
      orgName: n.orgName,
      city: n.location?.city || n.address?.city || '',
      state: n.location?.state || n.address?.state || '',
      status: n.status,
      registeredOn: n.createdAt ? new Date(n.createdAt).toISOString().slice(0, 10) : '',
      verifiedOn: n.verifiedAt ? new Date(n.verifiedAt).toISOString().slice(0, 10) : '',
      completedDonations: recvMap.get(String(n._id))?.donations || 0,
      itemsReceived: recvMap.get(String(n._id))?.items || 0,
      itemsDistributed: distMap.get(String(n._id))?.items || 0,
      peopleReached: distMap.get(String(n._id))?.people || 0,
      activeRequirements: reqMap.get(String(n._id)) || 0,
    }));
    return {
      title: 'NGO performance report',
      rows,
      columns: [
        { key: 'orgName', label: 'Organisation' },
        { key: 'city', label: 'City' },
        { key: 'state', label: 'State' },
        { key: 'status', label: 'Status' },
        { key: 'registeredOn', label: 'Registered' },
        { key: 'verifiedOn', label: 'Verified' },
        { key: 'completedDonations', label: 'Completed donations' },
        { key: 'itemsReceived', label: 'Items received' },
        { key: 'itemsDistributed', label: 'Items distributed' },
        { key: 'peopleReached', label: 'People reached' },
        { key: 'activeRequirements', label: 'Active requirements' },
      ],
      summary: {
        ngos: rows.length,
        verified: rows.filter((r) => r.status === NGO_STATUS.VERIFIED).length,
        itemsReceived: rows.reduce((s, r) => s + r.itemsReceived, 0),
        peopleReached: rows.reduce((s, r) => s + r.peopleReached, 0),
      },
    };
  }

  if (type === 'users') {
    const users = await User.find({ role: { $in: [ROLES.DONOR, ROLES.NGO] }, ...rangeFilter }).sort({ createdAt: -1 }).limit(5000);
    const rows = users.map((u) => ({
      name: u.name,
      email: u.email,
      role: u.role,
      phone: u.phone || '',
      active: u.isActive ? 'Yes' : 'No',
      joined: u.createdAt ? new Date(u.createdAt).toISOString().slice(0, 10) : '',
      lastLogin: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString().slice(0, 10) : 'Never',
    }));
    return {
      title: 'Users report',
      rows,
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'email', label: 'Email' },
        { key: 'role', label: 'Role' },
        { key: 'phone', label: 'Phone' },
        { key: 'active', label: 'Active' },
        { key: 'joined', label: 'Joined' },
        { key: 'lastLogin', label: 'Last login' },
      ],
      summary: {
        users: rows.length,
        donors: rows.filter((r) => r.role === ROLES.DONOR).length,
        ngos: rows.filter((r) => r.role === ROLES.NGO).length,
        inactive: rows.filter((r) => r.active === 'No').length,
      },
    };
  }

  if (type === 'categories') {
    const rows = await ClothingItem.aggregate([
      { $match: { donation: { $ne: null }, ...(range ? { createdAt: range } : {}) } },
      {
        $lookup: {
          from: 'donations',
          localField: 'donation',
          foreignField: '_id',
          as: 'don',
          pipeline: [{ $project: { status: 1 } }],
        },
      },
      { $unwind: { path: '$don', preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: '$category',
          entries: { $sum: 1 },
          quantity: { $sum: '$quantity' },
          deliveredQuantity: { $sum: { $cond: [{ $in: ['$don.status', [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED]] }, '$quantity', 0] } },
        },
      },
      { $sort: { quantity: -1 } },
    ]);
    const mapped = rows.map((r) => ({
      category: r._id,
      entries: r.entries,
      quantity: r.quantity,
      deliveredQuantity: r.deliveredQuantity,
      deliveredPercent: r.quantity ? round1((r.deliveredQuantity / r.quantity) * 100) : 0,
    }));
    return {
      title: 'Category performance report',
      rows: mapped,
      columns: [
        { key: 'category', label: 'Category' },
        { key: 'entries', label: 'Line items' },
        { key: 'quantity', label: 'Pieces donated' },
        { key: 'deliveredQuantity', label: 'Pieces delivered to NGOs' },
        { key: 'deliveredPercent', label: 'Delivered %' },
      ],
      summary: {
        categories: mapped.length,
        pieces: mapped.reduce((s, r) => s + r.quantity, 0),
        delivered: mapped.reduce((s, r) => s + r.deliveredQuantity, 0),
      },
    };
  }

  // monthly
  const months = lastNMonths(6);
  const since = months[0].start;
  const [donRows, compRows, donorRows, ngoRows, distRows] = await Promise.all([
    Donation.aggregate([{ $match: { createdAt: { $gte: since }, status: { $ne: 'draft' } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, donations: { $sum: 1 }, quantity: { $sum: '$totalQuantity' } } }]),
    Donation.aggregate([{ $match: { completedAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$completedAt' } }, completed: { $sum: 1 } } }]),
    User.aggregate([{ $match: { createdAt: { $gte: since }, role: ROLES.DONOR } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } }]),
    Ngo.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } }]),
    DistributionRecord.aggregate([{ $match: { distributionDate: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$distributionDate' } }, items: { $sum: '$totalQuantity' }, people: { $sum: '$beneficiaryCount' } } }]),
  ]);
  const toMap = (rows) => new Map(rows.map((r) => [r._id, r]));
  const dm = toMap(donRows);
  const cm = toMap(compRows);
  const um = toMap(donorRows);
  const nm = toMap(ngoRows);
  const xm = toMap(distRows);
  const rows = months.map((m) => ({
    month: m.fullLabel,
    donations: dm.get(m.key)?.donations || 0,
    quantity: dm.get(m.key)?.quantity || 0,
    completed: cm.get(m.key)?.completed || 0,
    newDonors: um.get(m.key)?.count || 0,
    newNgos: nm.get(m.key)?.count || 0,
    distributedItems: xm.get(m.key)?.items || 0,
    peopleReached: xm.get(m.key)?.people || 0,
  }));
  return {
    title: 'Monthly summary (last 6 months)',
    rows,
    columns: [
      { key: 'month', label: 'Month' },
      { key: 'donations', label: 'Donations submitted' },
      { key: 'quantity', label: 'Pieces submitted' },
      { key: 'completed', label: 'Donations completed' },
      { key: 'newDonors', label: 'New donors' },
      { key: 'newNgos', label: 'New NGO applications' },
      { key: 'distributedItems', label: 'Items distributed' },
      { key: 'peopleReached', label: 'People reached' },
    ],
    summary: {
      donations: rows.reduce((s, r) => s + r.donations, 0),
      pieces: rows.reduce((s, r) => s + r.quantity, 0),
      peopleReached: rows.reduce((s, r) => s + r.peopleReached, 0),
    },
  };
}

/** GET /api/admin/reports */
export const getReport = asyncHandler(async (req, res) => {
  const { type, from, to, format } = req.query;
  const report = await buildReport(type, from, to);

  if (format === 'csv') {
    const csv = toCsv(report.rows, report.columns);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="wearagain-${type}-report-${stamp}.csv"`);
    return res.send(`\uFEFF${csv}`);
  }

  return ok(res, { report: { type, title: report.title, columns: report.columns, rows: report.rows, summary: report.summary, from: from || null, to: to || null } });
});

/** GET /api/admin/reports/export-all — convenience JSON of every report for a quick overview. */
export const getReportTypes = asyncHandler(async (_req, res) => {
  return ok(res, {
    types: [
      { key: 'donations', label: 'Donations', description: 'Every donation with donor, NGO, status and quantity.' },
      { key: 'ngos', label: 'NGO performance', description: 'NGO verification status, items received and distributed.' },
      { key: 'users', label: 'Users', description: 'Donors and NGO accounts with activity.' },
      { key: 'categories', label: 'Categories', description: 'Pieces donated and delivered per category.' },
      { key: 'monthly', label: 'Monthly summary', description: 'Six-month trend of donations, users and distributions.' },
    ],
  });
});

/* ------------------------------------------------------------------ */
/* Activity logs                                                       */
/* ------------------------------------------------------------------ */

export const listLogs = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 15, maxLimit: 100 });
  const filter = {};
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ action: rx }, { description: rx }, { adminName: rx }, { entityType: rx }];
  }
  if (req.query.action) filter.action = new RegExp(`^${escapeRegex(req.query.action)}`, 'i');

  const [logs, total, actionRows] = await Promise.all([
    AdminLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AdminLog.countDocuments(filter),
    AdminLog.aggregate([{ $group: { _id: '$action', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 12 }]),
  ]);

  return ok(
    res,
    {
      logs: logs.map((l) => ({
        id: String(l._id),
        adminName: l.adminName || 'Administrator',
        action: l.action,
        entityType: l.entityType || '',
        entityId: l.entityId || '',
        description: l.description || '',
        metadata: l.metadata || {},
        ip: l.ip || '',
        createdAt: l.createdAt,
      })),
      actionCounts: actionRows.map((r) => ({ action: r._id, count: r.count })),
    },
    { meta: buildMeta(total, page, limit) },
  );
});
