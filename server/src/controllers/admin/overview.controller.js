import { User } from '../../models/User.js';
import { Ngo } from '../../models/Ngo.js';
import { Donation } from '../../models/Donation.js';
import { DonationMatch } from '../../models/DonationMatch.js';
import { Pickup } from '../../models/Pickup.js';
import { Delivery } from '../../models/Delivery.js';
import { DistributionRecord } from '../../models/DistributionRecord.js';
import { ROLES, DONATION_STATUS, NGO_STATUS } from '../../config/constants.js';
import { asyncHandler, ok } from '../../utils/response.js';
import { lastNMonths, round1 } from '../../utils/helpers.js';
import { serializeDonation } from '../../utils/serializers.js';
import { DONATION_POPULATE_WITH_DONOR } from '../../services/donationExtras.service.js';

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** GET /api/admin/overview — every number and chart point comes from live database data. */
export const getOverview = asyncHandler(async (_req, res) => {
  const months = lastNMonths(6);
  const since = months[0].start;
  const todayStart = startOfToday();
  const twoWeeksAgo = new Date(todayStart.getTime() - 13 * 86400000);

  const [
    totalDonors,
    totalNgos,
    pendingNgos,
    verifiedNgos,
    suspendedNgos,
    totalDonations,
    statusRows,
    deliveredAgg,
    activePickupCount,
    completedDeliveryCount,
    monthDonations,
    monthCompleted,
    categoryRows,
    ngoPerf,
    monthUsers,
    dailyRows,
    funnelAgg,
    recent,
    pendingList,
    demoDonationCount,
    demoNgoCount,
    distAgg,
    matchStats,
  ] = await Promise.all([
    User.countDocuments({ role: ROLES.DONOR }),
    Ngo.countDocuments({}),
    Ngo.countDocuments({ status: NGO_STATUS.PENDING }),
    Ngo.countDocuments({ status: NGO_STATUS.VERIFIED }),
    Ngo.countDocuments({ status: NGO_STATUS.SUSPENDED }),
    Donation.countDocuments({ status: { $ne: DONATION_STATUS.DRAFT } }),
    Donation.aggregate([{ $match: { status: { $ne: DONATION_STATUS.DRAFT } } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Donation.aggregate([
      { $match: { status: { $in: [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED] } } },
      { $group: { _id: null, quantity: { $sum: '$totalQuantity' }, donations: { $sum: 1 } } },
    ]),
    Pickup.countDocuments({ status: { $in: ['scheduled', 'rescheduled'] }, scheduledDate: { $gte: new Date(todayStart.getTime() - 24 * 3600 * 1000) } }),
    Delivery.countDocuments({ status: 'delivered' }),
    Donation.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, donations: { $sum: 1 }, quantity: { $sum: '$totalQuantity' } } },
    ]),
    Donation.aggregate([
      { $match: { completedAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$completedAt' } }, completed: { $sum: 1 }, completedQuantity: { $sum: '$totalQuantity' } } },
    ]),
    (async () => {
      const { ClothingItem } = await import('../../models/ClothingItem.js');
      return ClothingItem.aggregate([
        { $match: { donation: { $ne: null } } },
        { $group: { _id: '$category', quantity: { $sum: '$quantity' }, entries: { $sum: 1 } } },
        { $sort: { quantity: -1 } },
      ]);
    })(),
    Ngo.aggregate([
      { $match: { status: NGO_STATUS.VERIFIED } },
      {
        $lookup: {
          from: 'donations',
          let: { ngoId: '$_id' },
          pipeline: [
            { $match: { $expr: { $and: [{ $eq: ['$ngo', '$$ngoId'] }, { $in: ['$status', [DONATION_STATUS.DELIVERED, DONATION_STATUS.COMPLETED]] }] } } },
            { $group: { _id: null, quantity: { $sum: '$totalQuantity' }, donations: { $sum: 1 } } },
          ],
          as: 'recv',
        },
      },
      {
        $lookup: {
          from: 'distributionrecords',
          let: { ngoId: '$_id' },
          pipeline: [{ $match: { $expr: { $eq: ['$ngo', '$$ngoId'] } } }, { $group: { _id: null, people: { $sum: '$beneficiaryCount' } } }],
          as: 'dist',
        },
      },
      {
        $project: {
          orgName: 1,
          city: '$location.city',
          receivedQuantity: { $ifNull: [{ $arrayElemAt: ['$recv.quantity', 0] }, 0] },
          completedDonations: { $ifNull: [{ $arrayElemAt: ['$recv.donations', 0] }, 0] },
          peopleReached: { $ifNull: [{ $arrayElemAt: ['$dist.people', 0] }, 0] },
        },
      },
      { $sort: { receivedQuantity: -1, completedDonations: -1, orgName: 1 } },
      { $limit: 6 },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: since }, role: { $in: [ROLES.DONOR, ROLES.NGO] } } },
      { $group: { _id: { month: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, role: '$role' }, count: { $sum: 1 } } },
    ]),
    Donation.aggregate([
      { $match: { createdAt: { $gte: twoWeeksAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 }, quantity: { $sum: '$totalQuantity' } } },
    ]),
    Donation.aggregate([
      { $match: { status: { $ne: DONATION_STATUS.DRAFT } } },
      {
        $group: {
          _id: null,
          submitted: { $sum: 1 },
          matched: { $sum: { $cond: [{ $ne: ['$matchedAt', null] }, 1, 0] } },
          pickupScheduled: { $sum: { $cond: [{ $ne: ['$pickupScheduledAt', null] }, 1, 0] } },
          pickedUp: { $sum: { $cond: [{ $ne: ['$pickedUpAt', null] }, 1, 0] } },
          delivered: { $sum: { $cond: [{ $ne: ['$deliveredAt', null] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $ne: ['$completedAt', null] }, 1, 0] } },
        },
      },
    ]),
    Donation.find({}).sort({ updatedAt: -1 }).limit(6).populate(DONATION_POPULATE_WITH_DONOR),
    Ngo.find({ status: NGO_STATUS.PENDING }).sort({ createdAt: -1 }).limit(3),
    Donation.countDocuments({ isDemo: true }),
    Ngo.countDocuments({ isDemo: true }),
    DistributionRecord.aggregate([{ $group: { _id: null, people: { $sum: '$beneficiaryCount' }, items: { $sum: '$totalQuantity' } } }]),
    DonationMatch.aggregate([
      { $match: { status: { $in: ['awaiting_acceptance', 'info_requested', 'accepted', 'rejected'] } } },
      { $group: { _id: '$status', count: { $sum: 1 }, avgScore: { $avg: '$score' } } },
    ]),
  ]);

  const statusCounts = {};
  for (const row of statusRows) statusCounts[row._id] = row.count;

  const monthMap = new Map(monthDonations.map((m) => [m._id, m]));
  const completedMap = new Map(monthCompleted.map((m) => [m._id, m]));
  const trendMap = new Map(monthUsers.map((u) => [`${u._id.month}:${u._id.role}`, u.count]));

  const monthlyTrend = months.map((m) => ({
    key: m.key,
    label: m.label,
    fullLabel: m.fullLabel,
    donations: monthMap.get(m.key)?.donations || 0,
    quantity: monthMap.get(m.key)?.quantity || 0,
    completed: completedMap.get(m.key)?.completed || 0,
    completedQuantity: completedMap.get(m.key)?.completedQuantity || 0,
  }));

  const userRegistrationTrend = months.map((m) => ({
    key: m.key,
    label: m.label,
    donors: trendMap.get(`${m.key}:donor`) || 0,
    ngos: trendMap.get(`${m.key}:ngo`) || 0,
  }));

  const dailyMap = new Map(dailyRows.map((r) => [r._id, r]));
  const donationsOverTime = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(todayStart.getTime() - i * 86400000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const row = dailyMap.get(key);
    donationsOverTime.push({
      date: key,
      label: d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' }),
      donations: row?.count || 0,
      quantity: row?.quantity || 0,
    });
  }

  const totalCategoryQty = categoryRows.reduce((sum, r) => sum + r.quantity, 0) || 1;
  const categoryDistribution = categoryRows.map((r) => ({
    category: r._id,
    quantity: r.quantity,
    entries: r.entries,
    percent: Math.round((r.quantity / totalCategoryQty) * 1000) / 10,
  }));

  const funnel = funnelAgg[0] || { submitted: 0, matched: 0, pickupScheduled: 0, pickedUp: 0, delivered: 0, completed: 0 };
  const completionRate = funnel.submitted ? round1((funnel.completed / funnel.submitted) * 100) : 0;

  const matchByStatus = {};
  let weightedScore = 0;
  let scoredCount = 0;
  for (const row of matchStats) {
    matchByStatus[row._id] = row.count;
    weightedScore += (row.avgScore || 0) * row.count;
    scoredCount += row.count;
  }
  const accepted = matchByStatus.accepted || 0;
  const rejected = matchByStatus.rejected || 0;

  const inFlight =
    (statusCounts.submitted || 0) + (statusCounts.under_review || 0) + (statusCounts.matched || 0) + (statusCounts.pickup_scheduled || 0) + (statusCounts.picked_up || 0) + (statusCounts.in_transit || 0) + (statusCounts.delivered || 0);

  return ok(res, {
    cards: {
      totalUsers: totalDonors,
      totalDonors,
      totalNgos,
      pendingNgos,
      verifiedNgos,
      suspendedNgos,
      totalDonations,
      pendingDonations: (statusCounts.submitted || 0) + (statusCounts.under_review || 0),
      awaitingNgoResponse: statusCounts.matched || 0,
      inProgress: inFlight,
      successfulDonations: statusCounts.completed || 0,
      activePickups: activePickupCount,
      completedDeliveries: completedDeliveryCount,
      totalClothesDonated: deliveredAgg[0]?.quantity || 0,
      clothesAtNgos: deliveredAgg[0]?.quantity || 0,
      itemsDistributed: distAgg[0]?.items || 0,
      peopleReached: distAgg[0]?.people || 0,
    },
    statusCounts,
    charts: {
      donationsOverTime,
      monthlyTrend,
      categoryDistribution,
      ngoPerformance: ngoPerf.map((n) => ({
        id: String(n._id),
        orgName: n.orgName,
        city: n.city || '',
        receivedQuantity: n.receivedQuantity,
        completedDonations: n.completedDonations,
        peopleReached: n.peopleReached,
      })),
      userRegistrationTrend,
      funnel: [
        { stage: 'Submitted', count: funnel.submitted },
        { stage: 'Matched', count: funnel.matched },
        { stage: 'Pickup scheduled', count: funnel.pickupScheduled },
        { stage: 'Picked up', count: funnel.pickedUp },
        { stage: 'Delivered', count: funnel.delivered },
        { stage: 'Completed', count: funnel.completed },
      ],
      completionRate,
    },
    matching: {
      awaitingAcceptance: matchByStatus.awaiting_acceptance || 0,
      infoRequested: matchByStatus.info_requested || 0,
      accepted,
      rejected,
      avgScore: scoredCount ? round1(weightedScore / scoredCount) : 0,
      acceptanceRate: accepted + rejected ? round1((accepted / (accepted + rejected)) * 100) : 0,
    },
    recentDonations: recent.map((d) => serializeDonation(d)),
    pendingVerifications: pendingList.map((n) => ({
      id: String(n._id),
      orgName: n.orgName,
      city: n.location?.city || n.address?.city || '',
      contactPerson: n.contactPerson,
      submittedAt: n.createdAt,
    })),
    includesDemoData: demoDonationCount > 0 || demoNgoCount > 0,
    generatedAt: new Date(),
  });
});
