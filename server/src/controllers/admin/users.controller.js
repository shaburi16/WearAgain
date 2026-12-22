import { User } from '../../models/User.js';
import { Ngo } from '../../models/Ngo.js';
import { Donation } from '../../models/Donation.js';
import { ROLES, NGO_STATUS, NOTIFICATION_TYPES } from '../../config/constants.js';
import { asyncHandler, ok, buildMeta, parsePagination, escapeRegex } from '../../utils/response.js';
import { ApiError } from '../../utils/errors.js';
import { serializeUser, serializeNgoSelf, serializeDonation } from '../../utils/serializers.js';
import { DONATION_POPULATE } from '../../services/donationExtras.service.js';
import { logAdminAction } from '../../services/audit.service.js';
import { notifyUser } from '../../services/notification.service.js';
import { sendEmail } from '../../services/email.service.js';

/** GET /api/admin/users */
export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 100 });
  const { role, status, search } = req.query;
  const filter = {};
  if (role) filter.role = role;
  else filter.role = { $in: [ROLES.DONOR, ROLES.NGO] };
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  const userIds = users.map((u) => u._id);
  const [ngos, donationCounts] = await Promise.all([
    Ngo.find({ user: { $in: userIds } }).select('user orgName slug status location capacity'),
    Donation.aggregate([
      { $match: { donor: { $in: userIds }, status: { $ne: 'draft' } } },
      { $group: { _id: '$donor', count: { $sum: 1 }, quantity: { $sum: '$totalQuantity' } } },
    ]),
  ]);
  const ngoByUser = new Map(ngos.map((n) => [String(n.user), n]));
  const donationByUser = new Map(donationCounts.map((d) => [String(d._id), d]));

  const items = users.map((u) => {
    const out = serializeUser(u);
    const ngo = ngoByUser.get(String(u._id));
    if (ngo) {
      out.ngo = { id: String(ngo._id), orgName: ngo.orgName, slug: ngo.slug, status: ngo.status, city: ngo.location?.city || '' };
    }
    const d = donationByUser.get(String(u._id));
    out.donationsCount = d?.count || 0;
    out.itemsDonated = d?.quantity || 0;
    out.isDemo = Boolean(u.isDemo);
    return out;
  });

  return ok(res, { users: items }, { meta: buildMeta(total, page, limit) });
});

/** GET /api/admin/users/:id */
export const getUserDetail = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found.');

  const [ngo, donations, stats] = await Promise.all([
    user.role === ROLES.NGO ? Ngo.findOne({ user: user._id }).populate('documents') : null,
    Donation.find({ donor: user._id }).sort({ createdAt: -1 }).limit(10).populate(DONATION_POPULATE),
    Donation.aggregate([
      { $match: { donor: user._id, status: { $ne: 'draft' } } },
      { $group: { _id: '$status', count: { $sum: 1 }, quantity: { $sum: '$totalQuantity' } } },
    ]),
  ]);

  const counts = { total: 0, completed: 0, active: 0, items: 0 };
  for (const row of stats) {
    counts.total += row.count;
    counts.items += row.quantity;
    if (row._id === 'completed') counts.completed += row.count;
    if (!['completed', 'rejected', 'cancelled', 'draft'].includes(row._id)) counts.active += row.count;
  }

  return ok(res, {
    user: { ...serializeUser(user), isDemo: Boolean(user.isDemo) },
    ngo: ngo ? { ...serializeNgoSelf(ngo), activeLoad: 0 } : null,
    donations: donations.map((d) => serializeDonation(d)),
    stats: counts,
  });
});

/** PATCH /api/admin/users/:id/status — activate or deactivate an account. */
export const updateUserStatus = asyncHandler(async (req, res) => {
  const { isActive, reason } = req.body;
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found.');
  if (user.role === ROLES.ADMIN) {
    throw ApiError.forbidden('Administrator accounts cannot be activated or deactivated from user management.', 'ADMIN_PROTECTED');
  }
  if (!isActive && user.role === ROLES.DONOR) {
    const activeDonations = await Donation.countDocuments({
      donor: user._id,
      status: { $in: ['pickup_scheduled', 'picked_up', 'in_transit', 'delivered'] },
    });
    if (activeDonations > 0) {
      throw ApiError.conflict(
        `This donor has ${activeDonations} donation${activeDonations === 1 ? '' : 's'} in progress with an NGO. Resolve or cancel those donations before deactivating the account.`,
        'ACTIVE_DONATIONS',
      );
    }
  }
  if (!isActive && user.role === ROLES.NGO) {
    const ngo = await Ngo.findOne({ user: user._id });
    if (ngo && ngo.status === NGO_STATUS.VERIFIED) {
      throw ApiError.conflict('Verified NGOs must be suspended from NGO Management, which also blocks new donation matches.', 'USE_NGO_SUSPEND');
    }
  }

  const changed = user.isActive !== isActive;
  user.isActive = isActive;
  user.deactivationReason = isActive ? '' : reason || '';
  await user.save({ validateBeforeSave: false });

  if (changed) {
    await logAdminAction(req, {
      action: isActive ? 'user.activate' : 'user.deactivate',
      entityType: 'User',
      entityId: user._id,
      description: `${isActive ? 'Activated' : 'Deactivated'} ${user.role} account ${user.email}${reason ? ` — ${reason}` : ''}`,
      metadata: { email: user.email, role: user.role, reason: reason || '' },
    });
  }

  if (!isActive) {
    await notifyUser(user._id, {
      type: NOTIFICATION_TYPES.ACCOUNT,
      title: 'Your WearAgain account has been deactivated',
      message: `An administrator deactivated your account${reason ? `: ${reason}` : '.'} Please contact support if you believe this is a mistake.`,
      link: '',
      email: {
        subject: 'Your WearAgain account has been deactivated',
        text: `Hi ${user.name.split(' ')[0]}, your WearAgain account was deactivated by an administrator.${reason ? ` Reason: ${reason}.` : ''} Contact support if you believe this is a mistake.`,
      },
    });
  } else {
    await notifyUser(user._id, {
      type: NOTIFICATION_TYPES.ACCOUNT,
      title: 'Your WearAgain account has been reactivated',
      message: 'Welcome back! Your account is active again and you can sign in normally.',
      link: '',
    });
    sendEmail({
      to: user.email,
      subject: 'Your WearAgain account is active again',
      text: `Hi ${user.name.split(' ')[0]}, your WearAgain account has been reactivated. You can sign in again at any time.`,
    }).catch(() => {});
  }

  return ok(
    res,
    { user: { ...serializeUser(user), isDemo: Boolean(user.isDemo) } },
    { message: `${user.name} has been ${isActive ? 'activated' : 'deactivated'}.${changed ? ' The action was recorded in the admin activity log.' : ''}` },
  );
});
