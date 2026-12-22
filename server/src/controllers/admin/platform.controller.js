import { Settings } from '../../models/Settings.js';
import { NgoRequirement } from '../../models/NgoRequirement.js';
import { ClothingItem } from '../../models/ClothingItem.js';
import { Notification } from '../../models/Notification.js';
import { Feedback } from '../../models/Feedback.js';
import { User } from '../../models/User.js';
import { Ngo } from '../../models/Ngo.js';
import { ROLES, NGO_STATUS, NOTIFICATION_TYPES, DEFAULT_SETTINGS } from '../../config/constants.js';
import { asyncHandler, ok, created, buildMeta, parsePagination, escapeRegex } from '../../utils/response.js';
import { ApiError } from '../../utils/errors.js';
import { slugify } from '../../utils/helpers.js';
import { getSettings, invalidateSettings } from '../../services/settings.service.js';
import { logAdminAction } from '../../services/audit.service.js';
import { notifyUser } from '../../services/notification.service.js';
import { sendEmail } from '../../services/email.service.js';
import { serializeFeedback } from '../feedback.controller.js';

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export const getAdminSettings = asyncHandler(async (_req, res) => {
  const settings = await getSettings();
  return ok(res, {
    settings: {
      platformName: settings.platformName,
      tagline: settings.tagline,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      address: settings.address,
      socials: settings.socials,
      donation: settings.donation,
      notifications: settings.notifications,
      policies: settings.policies,
      categories: settings.categories,
      updatedAt: settings.updatedAt,
    },
  });
});

export const updateAdminSettings = asyncHandler(async (req, res) => {
  const settings = await Settings.findOne({ key: 'platform' });
  if (!settings) throw ApiError.notFound('Settings not initialised.');
  const body = req.body;

  const before = {
    autoMatchThreshold: settings.donation?.autoMatchThreshold,
    minRecommendationScore: settings.donation?.minRecommendationScore,
    maxItemsPerDonation: settings.donation?.maxItemsPerDonation,
    maxImagesPerItem: settings.donation?.maxImagesPerItem,
  };

  for (const key of ['platformName', 'tagline', 'supportEmail', 'supportPhone', 'address']) {
    if (body[key] !== undefined) settings[key] = body[key];
  }
  if (body.socials) {
    settings.socials = { ...settings.socials.toObject(), ...body.socials };
  }
  if (body.donation) {
    const next = { ...settings.donation.toObject(), ...body.donation };
    if (next.minPickupLeadDays > next.maxPickupLeadDays) {
      throw ApiError.validation([{ field: 'donation.minPickupLeadDays', message: 'Minimum pickup lead days cannot be greater than maximum pickup lead days.' }]);
    }
    if (next.minRecommendationScore > next.autoMatchThreshold) {
      throw ApiError.validation([
        { field: 'donation.minRecommendationScore', message: 'Minimum recommendation score cannot be greater than the auto-match threshold.' },
      ]);
    }
    settings.donation = next;
  }
  if (body.notifications) settings.notifications = { ...settings.notifications.toObject(), ...body.notifications };
  if (body.policies) settings.policies = { ...settings.policies.toObject(), ...body.policies };
  settings.updatedBy = req.user._id;
  await settings.save();
  invalidateSettings();

  const changedKeys = [];
  for (const key of Object.keys(body)) {
    if (body[key] !== undefined && key !== 'policies') changedKeys.push(key);
  }
  if (settings.donation?.autoMatchThreshold !== before.autoMatchThreshold) changedKeys.push(`autoMatchThreshold: ${before.autoMatchThreshold} → ${settings.donation.autoMatchThreshold}`);
  if (settings.donation?.minRecommendationScore !== before.minRecommendationScore) {
    changedKeys.push(`minRecommendationScore: ${before.minRecommendationScore} → ${settings.donation.minRecommendationScore}`);
  }

  await logAdminAction(req, {
    action: 'settings.update',
    entityType: 'Settings',
    entityId: 'platform',
    description: `Updated platform settings (${[...new Set(changedKeys)].join(', ') || 'no changes'}).`,
    metadata: { sections: Object.keys(body) },
  });

  return ok(res, { settings: settings.toObject() }, { message: 'Settings saved. Changes apply immediately across the platform.' });
});

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export const listCategoriesAdmin = asyncHandler(async (_req, res) => {
  const settings = await getSettings();
  const usage = await ClothingItem.aggregate([
    { $match: { donation: { $ne: null } } },
    { $group: { _id: '$category', quantity: { $sum: '$quantity' }, entries: { $sum: 1 } } },
  ]);
  const usageMap = new Map(usage.map((u) => [u._id, u]));
  return ok(res, {
    categories: settings.categories.map((c) => ({
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      active: c.active,
      isDefault: Boolean(c.isDefault),
      itemsDonated: usageMap.get(c.name)?.quantity || 0,
      itemEntries: usageMap.get(c.name)?.entries || 0,
    })),
  });
});

export const createCategory = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const name = req.body.name.trim();
  const slug = slugify(name);
  if (!slug) throw ApiError.validation([{ field: 'name', message: 'Use letters or numbers in the category name.' }]);
  if (settings.categories.some((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase())) {
    throw ApiError.conflict('A category with this name already exists.', 'CATEGORY_EXISTS');
  }
  settings.categories.push({ name, slug, description: req.body.description || '', active: req.body.active !== false, isDefault: false });
  await settings.save();
  invalidateSettings();

  await logAdminAction(req, {
    action: 'category.create',
    entityType: 'Settings',
    entityId: slug,
    description: `Created clothing category "${name}".`,
    metadata: { name, slug },
  });
  return created(res, { category: { name, slug, description: req.body.description || '', active: req.body.active !== false, isDefault: false } }, { message: `Category "${name}" added.` });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const category = settings.categories.find((c) => c.slug === req.params.slug);
  if (!category) throw ApiError.notFound('Category not found.');

  const body = req.body;
  const oldName = category.name;
  if (body.name !== undefined && body.name.trim() !== category.name) {
    const newName = body.name.trim();
    const duplicate = settings.categories.some((c) => c.slug !== category.slug && c.name.toLowerCase() === newName.toLowerCase());
    if (duplicate) throw ApiError.conflict('Another category already uses this name.', 'CATEGORY_EXISTS');
    category.name = newName;
    // Keep existing donations, requirements and distribution records consistent with the new label.
    await Promise.all([
      NgoRequirement.updateMany({ category: oldName }, { $set: { category: newName } }),
      ClothingItem.updateMany({ category: oldName }, { $set: { category: newName } }),
    ]);
  }
  if (body.description !== undefined) category.description = body.description;
  if (body.active !== undefined) {
    if (body.active === false) {
      const otherActive = settings.categories.some((c) => c.slug !== category.slug && c.active);
      if (!otherActive) {
        throw ApiError.conflict('At least one category must stay active for donations to be submitted.', 'LAST_CATEGORY');
      }
    }
    category.active = body.active;
  }
  await settings.save();
  invalidateSettings();

  await logAdminAction(req, {
    action: 'category.update',
    entityType: 'Settings',
    entityId: category.slug,
    description: `Updated category "${category.name}"${oldName !== category.name ? ` (renamed from "${oldName}")` : ''}.`,
    metadata: { slug: category.slug, oldName, active: category.active },
  });
  return ok(res, { category: { name: category.name, slug: category.slug, description: category.description || '', active: category.active, isDefault: Boolean(category.isDefault) } }, { message: 'Category updated.' });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const index = settings.categories.findIndex((c) => c.slug === req.params.slug);
  if (index === -1) throw ApiError.notFound('Category not found.');
  const category = settings.categories[index];
  if (settings.categories.length <= 1) throw ApiError.conflict('At least one category is required.', 'LAST_CATEGORY');

  const [itemCount, reqCount] = await Promise.all([
    ClothingItem.countDocuments({ category: category.name, donation: { $ne: null } }),
    NgoRequirement.countDocuments({ category: category.name }),
  ]);
  if (itemCount > 0 || reqCount > 0) {
    throw ApiError.conflict(
      `"${category.name}" is referenced by ${itemCount} donated item ${itemCount === 1 ? 'entry' : 'entries'} and ${reqCount} NGO requirement${reqCount === 1 ? '' : 's'}. Deactivate it instead so history stays intact.`,
      'CATEGORY_IN_USE',
    );
  }
  settings.categories.splice(index, 1);
  await settings.save();
  invalidateSettings();

  await logAdminAction(req, {
    action: 'category.delete',
    entityType: 'Settings',
    entityId: category.slug,
    description: `Deleted unused category "${category.name}".`,
    metadata: { slug: category.slug, name: category.name },
  });
  return ok(res, null, { message: `Category "${category.name}" deleted.` });
});

/* ------------------------------------------------------------------ */
/* Broadcast notifications                                             */
/* ------------------------------------------------------------------ */

export const listBroadcasts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 50 });
  const [broadcasts, total] = await Promise.all([
    Notification.find({ isBroadcast: true }).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('sentBy', 'name email'),
    Notification.countDocuments({ isBroadcast: true }),
  ]);

  return ok(
    res,
    {
      broadcasts: broadcasts.map((b) => ({
        id: String(b._id),
        title: b.title,
        message: b.message,
        audience: b.audience,
        recipientCount: b.recipientCount || 0,
        sentBy: b.sentBy ? b.sentBy.name : 'Administrator',
        createdAt: b.createdAt,
      })),
      audienceOptions: [
        { key: 'all', label: 'Everyone', description: 'All active donors and NGO accounts.' },
        { key: 'donors', label: 'Donors', description: 'All active donor accounts.' },
        { key: 'ngos', label: 'All NGOs', description: 'Every active NGO account, including pending applications.' },
        { key: 'verified_ngos', label: 'Verified NGOs', description: 'NGO accounts whose organisation is verified and active.' },
      ],
    },
    { meta: buildMeta(total, page, limit) },
  );
});

export const sendBroadcast = asyncHandler(async (req, res) => {
  const { title, message, audience } = req.body;
  const settings = await getSettings();
  if (settings.notifications?.broadcastEnabled === false) {
    throw ApiError.conflict('Broadcast notifications are disabled in Settings → Notifications. Enable them before sending a broadcast.', 'BROADCAST_DISABLED');
  }

  let recipients = [];
  if (audience === 'donors') {
    recipients = await User.find({ role: ROLES.DONOR, isActive: true }).select('_id name email preferences');
  } else if (audience === 'ngos') {
    recipients = await User.find({ role: ROLES.NGO, isActive: true }).select('_id name email preferences');
  } else if (audience === 'verified_ngos') {
    const ngos = await Ngo.find({ status: NGO_STATUS.VERIFIED }).select('user');
    recipients = await User.find({ _id: { $in: ngos.map((n) => n.user) }, isActive: true }).select('_id name email preferences');
  } else {
    recipients = await User.find({ role: { $in: [ROLES.DONOR, ROLES.NGO] }, isActive: true }).select('_id name email preferences');
  }

  if (!recipients.length) throw ApiError.conflict('There are no active recipients in that audience yet.', 'NO_RECIPIENTS');

  const now = new Date();
  const docs = recipients.map((u) => ({
    user: u._id,
    type: NOTIFICATION_TYPES.BROADCAST,
    title,
    message,
    link: '',
    meta: { audience, broadcast: true },
    isBroadcast: false,
    createdAt: now,
    updatedAt: now,
  }));
  await Notification.insertMany(docs, { ordered: false });

  await Notification.create({
    user: null,
    type: NOTIFICATION_TYPES.BROADCAST,
    title,
    message,
    audience,
    isBroadcast: true,
    sentBy: req.user._id,
    recipientCount: recipients.length,
  });

  // Send email copies where SMTP is configured (the email service logs to the dev outbox otherwise).
  const emailRecipients = recipients.filter((u) => u.preferences?.emailNotifications !== false).slice(0, 1);
  for (const u of emailRecipients) {
    // eslint-disable-next-line no-await-in-loop
    await sendEmail({
      to: u.email,
      subject: `[WearAgain] ${title}`,
      text: `Hi ${String(u.name).split(' ')[0]},\n\n${message}\n\n— The WearAgain team`,
    });
  }

  await logAdminAction(req, {
    action: 'broadcast.send',
    entityType: 'Notification',
    entityId: 'broadcast',
    description: `Sent broadcast "${title}" to ${audience} (${recipients.length} recipients).`,
    metadata: { title, audience, recipientCount: recipients.length },
  });

  return created(
    res,
    { recipientCount: recipients.length },
    { message: `Broadcast sent to ${recipients.length} ${recipients.length === 1 ? 'recipient' : 'recipients'}. It was also recorded in the audit log.` },
  );
});

/* ------------------------------------------------------------------ */
/* Feedback                                                            */
/* ------------------------------------------------------------------ */

export const listFeedback = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10, maxLimit: 50 });
  const { status, search, category } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ subject: rx }, { message: rx }];
  }

  const [items, total, statusRows] = await Promise.all([
    Feedback.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name email role'),
    Feedback.countDocuments(filter),
    Feedback.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  const counts = { all: 0, open: 0, in_review: 0, resolved: 0, closed: 0 };
  for (const row of statusRows) {
    counts[row._id] = row.count;
    counts.all += row.count;
  }
  return ok(res, { feedback: items.map(serializeFeedback), counts }, { meta: buildMeta(total, page, limit) });
});

export const updateFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.findById(req.params.id).populate('user', 'name email role');
  if (!feedback) throw ApiError.notFound('Feedback entry not found.');
  const { status, adminResponse } = req.body;
  const previousStatus = feedback.status;
  const responseText = (adminResponse || '').trim();

  feedback.status = status;
  if (responseText) {
    feedback.adminResponse = { message: responseText, respondedBy: req.user._id, respondedAt: new Date() };
  }
  await feedback.save();

  await logAdminAction(req, {
    action: 'feedback.update',
    entityType: 'Feedback',
    entityId: feedback._id,
    description: `Updated feedback "${feedback.subject}" → ${status}${responseText ? ' with a reply to the user' : ''}.`,
    metadata: { from: previousStatus, to: status, responded: Boolean(responseText) },
  });

  if (responseText) {
    await notifyUser(feedback.user._id || feedback.user, {
      type: NOTIFICATION_TYPES.FEEDBACK,
      title: 'WearAgain support replied to your message',
      message: `Re: ${feedback.subject} — ${responseText}`,
      link: feedback.role === 'ngo' ? '/ngo/notifications' : '/donor/help',
      email: { subject: `Re: ${feedback.subject}`, text: `Hi,\n\nThanks for reaching out to WearAgain. Our team replied:\n\n${responseText}\n\n— WearAgain Support` },
    });
  }

  return ok(res, { feedback: serializeFeedback(feedback) }, { message: responseText ? 'Feedback updated and the reply was sent to the user.' : 'Feedback updated.' });
});
