import { DONATION_STATUS_LABELS, TRACKING_STAGES } from '../config/constants.js';

/* ------------------------------- Users ------------------------------- */

export function serializeUser(user, ngo = null) {
  if (!user) return null;
  const obj = typeof user.toObject === 'function' ? user.toObject({ virtuals: true }) : user;
  const out = {
    id: String(obj._id || obj.id),
    name: obj.name,
    email: obj.email,
    phone: obj.phone || '',
    role: obj.role,
    avatar: { url: obj.avatar?.url || '' },
    initials: obj.initials || initialsOf(obj.name),
    isActive: obj.isActive,
    preferences: obj.preferences || {},
    addresses: (obj.addresses || []).map((a) => ({
      id: a._id ? String(a._id) : undefined,
      label: a.label,
      line1: a.line1,
      line2: a.line2 || '',
      city: a.city,
      state: a.state || '',
      pincode: a.pincode || '',
      isDefault: Boolean(a.isDefault),
    })),
    createdAt: obj.createdAt,
    lastLoginAt: obj.lastLoginAt || null,
  };
  if (ngo) out.ngo = serializeNgoSelf(ngo);
  return out;
}

function initialsOf(name = '') {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function serializeUserBrief(user) {
  if (!user) return null;
  return {
    id: String(user._id || user.id),
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    initials: initialsOf(user.name),
    createdAt: user.createdAt,
  };
}

/* -------------------------------- NGOs -------------------------------- */

export function serializeRequirement(req) {
  const needed = req.quantityNeeded || 0;
  const fulfilled = req.quantityFulfilled || 0;
  return {
    id: String(req._id),
    category: req.category,
    itemType: req.itemType || '',
    sizes: req.sizes || [],
    quantityNeeded: needed,
    quantityFulfilled: fulfilled,
    quantityRemaining: Math.max(0, needed - fulfilled),
    progressPercent: needed ? Math.min(100, Math.round((fulfilled / needed) * 100)) : 0,
    urgency: req.urgency,
    description: req.description || '',
    status: req.status,
    createdAt: req.createdAt,
    updatedAt: req.updatedAt,
  };
}

/** Private view of an NGO for its own dashboard. */
export function serializeNgoSelf(ngo) {
  if (!ngo) return null;
  return {
    id: String(ngo._id),
    orgName: ngo.orgName,
    slug: ngo.slug,
    regNumber: ngo.regNumber,
    regType: ngo.regType,
    contactPerson: ngo.contactPerson,
    email: ngo.email,
    phone: ngo.phone,
    website: ngo.website || '',
    foundedYear: ngo.foundedYear || null,
    description: ngo.description,
    address: ngo.address,
    location: ngo.location,
    focusAreas: ngo.focusAreas || [],
    serviceAreas: ngo.serviceAreas || [],
    operatingDays: ngo.operatingDays || [],
    status: ngo.status,
    statusReason: ngo.statusReason || '',
    verifiedAt: ngo.verifiedAt || null,
    reviewedAt: ngo.reviewedAt || null,
    capacity: ngo.capacity || { maxOpenDonations: 8 },
    acceptingDonations: ngo.acceptingDonations,
    documents: (ngo.documents || []).map((d) => serializeDocument(d)),
    createdAt: ngo.createdAt,
  };
}

export function serializeDocument(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    size: doc.size,
    status: doc.status,
    reviewNote: doc.reviewNote || '',
    uploadedAt: doc.createdAt,
    reviewedAt: doc.reviewedAt || null,
  };
}

/** Public NGO card for the landing page / directory. */
export function serializeNgoPublic(ngo, { requirements = [], stats = null, activeLoad = 0 } = {}) {
  if (!ngo) return null;
  return {
    id: String(ngo._id),
    orgName: ngo.orgName,
    slug: ngo.slug,
    description: ngo.description,
    city: ngo.location?.city || ngo.address?.city || '',
    state: ngo.location?.state || ngo.address?.state || '',
    address: ngo.address,
    focusAreas: ngo.focusAreas || [],
    serviceAreas: ngo.serviceAreas || [],
    status: ngo.status,
    verifiedAt: ngo.verifiedAt || null,
    acceptingDonations: ngo.acceptingDonations,
    capacity: { maxOpenDonations: ngo.capacity?.maxOpenDonations || 8 },
    activeLoad,
    requirements: requirements.map(serializeRequirement),
    stats: stats || undefined,
  };
}

/* ------------------------------ AI scans ------------------------------- */

export function serializeScan(scan) {
  if (!scan) return null;
  const failed = scan.status === 'failed';
  return {
    id: String(scan._id),
    provider: scan.provider,
    model: scan.model || '',
    status: scan.status,
    isDemo: Boolean(scan.isDemo),
    confidence: scan.result?.confidence || 0,
    result: failed
      ? null
      : {
          category: scan.result?.category || '',
          type: scan.result?.type || '',
          color: scan.result?.color || '',
          condition: scan.result?.condition || '',
          confidence: scan.result?.confidence || 0,
          details: scan.result?.details || [],
          suggestedTitle: scan.result?.suggestedTitle || '',
        },
    error: failed ? 'The AI could not analyse this image right now. Please fill in the item details manually.' : '',
    durationMs: scan.durationMs || 0,
    createdAt: scan.createdAt,
  };
}

/* ------------------------------ Donations ------------------------------ */

export function serializeItem(item) {
  if (!item) return null;
  const scan = item.aiScan;
  return {
    id: String(item._id),
    category: item.category,
    type: item.type,
    size: item.size,
    quantity: item.quantity,
    condition: item.condition,
    color: item.color || '',
    description: item.description || '',
    images: (item.images || []).map((img) => ({ url: img.url })),
    aiScan: scan && scan.provider && scan.provider !== 'manual'
      ? {
          provider: scan.provider,
          category: scan.category || '',
          type: scan.type || '',
          color: scan.color || '',
          condition: scan.condition || '',
          confidence: scan.confidence || 0,
          details: scan.details || [],
          applied: Boolean(scan.applied),
        }
      : null,
  };
}

export function serializeMatch(match, { includeBreakdown = true } = {}) {
  if (!match) return null;
  const ngo = match.ngo && match.ngo.orgName ? serializeNgoBrief(match.ngo) : undefined;
  return {
    id: String(match._id),
    donationId: String(match.donation?._id || match.donation),
    ngoId: String(match.ngo?._id || match.ngo),
    ...(ngo ? { ngo } : {}),
    score: match.score,
    band: match.band,
    ...(includeBreakdown ? { breakdown: match.breakdown || [] } : {}),
    reasons: match.reasons || [],
    method: match.method,
    status: match.status,
    assignedBy: match.assignedBy,
    overrideNote: match.overrideNote || '',
    rejectionReason: match.rejectionReason || '',
    rejectedAt: match.rejectedAt || null,
    infoRequest: match.infoRequest?.message
      ? {
          message: match.infoRequest.message,
          requestedAt: match.infoRequest.requestedAt,
          response: match.infoRequest.response || '',
          respondedAt: match.infoRequest.respondedAt || null,
        }
      : null,
    acceptedAt: match.acceptedAt || null,
    createdAt: match.createdAt,
    snapshot: match.snapshot || null,
  };
}

export function serializeNgoBrief(ngo) {
  if (!ngo) return null;
  return {
    id: String(ngo._id),
    orgName: ngo.orgName,
    slug: ngo.slug,
    city: ngo.location?.city || ngo.address?.city || '',
    state: ngo.location?.state || ngo.address?.state || '',
    phone: ngo.phone || '',
    email: ngo.email || '',
  };
}

export function serializePickup(pickup) {
  if (!pickup) return null;
  return {
    id: String(pickup._id),
    donationId: String(pickup.donation?._id || pickup.donation),
    ngoId: String(pickup.ngo?._id || pickup.ngo),
    status: pickup.status,
    scheduledDate: pickup.scheduledDate,
    slot: pickup.slot,
    address: pickup.addressSnapshot || {},
    contactName: pickup.contactName || '',
    contactPhone: pickup.contactPhone || '',
    instructions: pickup.instructions || '',
    rescheduleCount: pickup.rescheduleCount || 0,
    completedAt: pickup.completedAt || null,
    collectedQuantity: pickup.collectedQuantity ?? null,
    notes: pickup.notes || '',
    history: (pickup.history || []).map((h) => ({ status: h.status, at: h.at, byRole: h.byRole || 'system', note: h.note || '' })),
    createdAt: pickup.createdAt,
  };
}

export function serializeDelivery(delivery) {
  if (!delivery) return null;
  return {
    id: String(delivery._id),
    donationId: String(delivery.donation?._id || delivery.donation),
    pickupId: delivery.pickup ? String(delivery.pickup._id || delivery.pickup) : null,
    status: delivery.status,
    dispatchedAt: delivery.dispatchedAt || null,
    deliveredAt: delivery.deliveredAt || null,
    receivedBy: delivery.receivedBy || '',
    receivedQuantity: delivery.receivedQuantity ?? null,
    notes: delivery.notes || '',
    issue: delivery.issue || '',
    history: (delivery.history || []).map((h) => ({ status: h.status, at: h.at, byRole: h.byRole || 'system', note: h.note || '' })),
    createdAt: delivery.createdAt,
  };
}

export function serializeDistribution(record) {
  if (!record) return null;
  return {
    id: String(record._id),
    donationId: record.donation ? String(record.donation._id || record.donation) : null,
    items: record.items || [],
    totalQuantity: record.totalQuantity,
    distributionDate: record.distributionDate,
    beneficiaryGroup: record.beneficiaryGroup,
    beneficiaryCount: record.beneficiaryCount || 0,
    location: record.location,
    notes: record.notes || '',
    createdAt: record.createdAt,
  };
}

/**
 * Serialize a donation. Expects populated `items`, `ngo`, `activeMatch`, and optionally `donor`.
 */
export function serializeDonation(donation, { detail = false } = {}) {
  if (!donation) return null;
  const items = (donation.items || []).map((it) => (it && it.category ? serializeItem(it) : null)).filter(Boolean);
  const ngo = donation.ngo && donation.ngo.orgName ? serializeNgoBrief(donation.ngo) : null;
  const match = donation.activeMatch && donation.activeMatch.status ? serializeMatch(donation.activeMatch) : null;

  const base = {
    id: String(donation._id),
    code: donation.code,
    status: donation.status,
    statusLabel: DONATION_STATUS_LABELS[donation.status] || donation.status,
    totalQuantity: donation.totalQuantity,
    itemCount: donation.itemCount || items.length,
    items,
    pickupAddress: donation.pickupAddress,
    preferredPickupDate: donation.preferredPickupDate,
    preferredPickupSlot: donation.preferredPickupSlot || '',
    instructions: donation.instructions || '',
    ngo,
    activeMatch: match,
    flagged: donation.flagged?.isFlagged ? { isFlagged: true, reason: donation.flagged.reason || '' } : { isFlagged: false },
    createdAt: donation.createdAt,
    updatedAt: donation.updatedAt,
    submittedAt: donation.submittedAt || null,
    matchedAt: donation.matchedAt || null,
    pickupScheduledAt: donation.pickupScheduledAt || null,
    pickedUpAt: donation.pickedUpAt || null,
    deliveredAt: donation.deliveredAt || null,
    completedAt: donation.completedAt || null,
    stageIndex: TRACKING_STAGES.indexOf(donation.status),
    isDemo: Boolean(donation.isDemo),
  };

  if (donation.donor && donation.donor.name) base.donor = serializeUserBrief(donation.donor);

  if (detail) {
    base.statusHistory = (donation.statusHistory || []).map((h) => ({
      status: h.status,
      statusLabel: DONATION_STATUS_LABELS[h.status] || h.status,
      at: h.at,
      byRole: h.byRole || 'system',
      note: h.note || '',
    }));
    base.rejectionReason = donation.rejectionReason || '';
    base.cancellation = donation.cancellation?.at ? donation.cancellation : null;
    base.adminNotes = donation.adminNotes || '';
  }
  return base;
}
