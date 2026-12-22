import { User } from '../models/User.js';
import { NgoRequirement } from '../models/NgoRequirement.js';
import { DONATION_STATUS, TRACKING_STAGES, DONATION_STATUS_LABELS } from '../config/constants.js';
import { notifyUser, appLink } from './notification.service.js';
import { donationStatusEmail } from './email.service.js';

/**
 * Append a status change to a donation's audit trail and stamp the matching timestamp field.
 * Does NOT save the document — callers save after making any related changes.
 */
export function pushStatus(donation, status, { by = null, byRole = 'system', note = '' } = {}) {
  const at = new Date();
  donation.status = status;
  donation.statusHistory.push({ status, at, by: by || undefined, byRole, note });
  const stampField = {
    [DONATION_STATUS.MATCHED]: 'matchedAt',
    [DONATION_STATUS.PICKUP_SCHEDULED]: 'pickupScheduledAt',
    [DONATION_STATUS.PICKED_UP]: 'pickedUpAt',
    [DONATION_STATUS.DELIVERED]: 'deliveredAt',
    [DONATION_STATUS.COMPLETED]: 'completedAt',
  }[status];
  if (stampField) donation[stampField] = at;
}

/** Notify a donor in-app and by email about a donation event. */
export async function notifyDonorStatus(donation, { type, title, message, link, email = true }) {
  const path = link || `/donor/donations/${donation._id}`;
  let emailPayload = null;
  if (email) {
    try {
      const donor = await User.findById(donation.donor).select('name email');
      if (donor) {
        emailPayload = donationStatusEmail({
          title,
          message,
          donorName: donor.name.split(' ')[0],
          link: appLink(path),
        });
      }
    } catch (err) {
      console.warn('[donation] could not build donor email:', err.message);
    }
  }
  return notifyUser(donation.donor, {
    type,
    title,
    message,
    link: path,
    meta: { donationId: String(donation._id), code: donation.code },
    email: emailPayload,
  });
}

/**
 * Build the donor/admin-facing tracking timeline from the donation's status history.
 * Returns ordered stages with state: 'done' | 'current' | 'upcoming' | 'stopped'.
 */
export function buildTimeline(donation, { pickup = null, delivery = null } = {}) {
  const history = donation.statusHistory || [];
  const latestFor = (status) => {
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (history[i].status === status) return history[i];
    }
    return null;
  };
  const isTerminalStop = [DONATION_STATUS.REJECTED, DONATION_STATUS.CANCELLED].includes(donation.status);
  let currentAssigned = false;

  const stages = TRACKING_STAGES.map((stage) => {
    const entry = latestFor(stage);
    let state = 'upcoming';
    if (entry) state = 'done';
    else if (!isTerminalStop && !currentAssigned) {
      state = 'current';
      currentAssigned = true;
    } else if (isTerminalStop) state = 'stopped';
    return {
      key: stage,
      label: DONATION_STATUS_LABELS[stage],
      state,
      at: entry?.at || null,
      note: entry?.note || '',
    };
  });

  // If the donation is still in draft, there is no active "current" stage to highlight.
  if (donation.status === DONATION_STATUS.DRAFT) {
    stages.forEach((s) => {
      s.state = 'upcoming';
    });
  }
  // Under review does not have its own stage; surface it on the active stage.
  if (donation.status === DONATION_STATUS.UNDER_REVIEW) {
    const current = stages.find((s) => s.state === 'current');
    if (current) current.label = 'Submitted — under review';
  }

  return {
    stages,
    pickup: pickup
      ? { _id: pickup._id, status: pickup.status, scheduledDate: pickup.scheduledDate, slot: pickup.slot, completedAt: pickup.completedAt }
      : null,
    delivery: delivery ? { _id: delivery._id, status: delivery.status, dispatchedAt: delivery.dispatchedAt, deliveredAt: delivery.deliveredAt } : null,
  };
}

/**
 * When a donation is completed, credit the NGO's active requirements so matching
 * reflects what they still need. Best-effort: never breaks completion if it fails.
 */
export async function fulfillNgoRequirements(donation, items) {
  try {
    if (!donation.ngo) return;
    const requirements = await NgoRequirement.find({ ngo: donation.ngo, status: 'active' }).sort({ urgency: -1, createdAt: 1 });
    for (const item of items) {
      const candidates = requirements.filter((r) => r.category === item.category);
      let remainingToCredit = item.quantity;
      // Prefer a requirement whose itemType overlaps, then fall back to any requirement in the category.
      const itemTokens = tokenizeLoose(item.type);
      const ordered = candidates.sort((a, b) => overlapScore(b.itemType, itemTokens) - overlapScore(a.itemType, itemTokens));
      for (const req of ordered) {
        if (remainingToCredit <= 0) break;
        const remaining = Math.max(0, req.quantityNeeded - req.quantityFulfilled);
        if (remaining <= 0) continue;
        const credit = Math.min(remaining, remainingToCredit);
        req.quantityFulfilled += credit;
        remainingToCredit -= credit;
        if (req.quantityFulfilled >= req.quantityNeeded) req.status = 'fulfilled';
        // eslint-disable-next-line no-await-in-loop
        await req.save();
      }
    }
  } catch (err) {
    console.error('[donation] failed to update NGO requirement progress:', err.message);
  }
}

function tokenizeLoose(text = '') {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
}

function overlapScore(itemType = '', tokens = []) {
  if (!itemType) return 0;
  const reqTokens = tokenizeLoose(itemType);
  return reqTokens.filter((t) => tokens.some((x) => x.startsWith(t.slice(0, 4)) || t.startsWith(x.slice(0, 4)))).length;
}
