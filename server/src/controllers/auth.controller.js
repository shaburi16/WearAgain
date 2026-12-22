import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { Ngo } from '../models/Ngo.js';
import { NgoDocument } from '../models/NgoDocument.js';
import { NgoRequirement } from '../models/NgoRequirement.js';
import { PasswordResetToken } from '../models/PasswordResetToken.js';
import { ROLES, NGO_STATUS, DOC_TYPES, findCity } from '../config/constants.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/errors.js';
import { ok, created, asyncHandler } from '../utils/response.js';
import { signAuthToken, setAuthCookie, clearAuthCookie, randomToken, hashToken } from '../utils/tokens.js';
import { parseOrThrow, tryParseJson } from '../utils/zod.js';
import { slugify } from '../utils/helpers.js';
import { serializeUser, serializeNgoSelf } from '../utils/serializers.js';
import { registerNgoSchema } from '../validators/auth.validators.js';
import { requirementBody } from '../validators/ngo.validators.js';
import { sendEmail, welcomeEmail, ngoDecisionEmail, resetPasswordEmail } from '../services/email.service.js';
import { notifyAdmins } from '../services/notification.service.js';
import { getActiveCategoryNames, assertActiveCategory } from '../services/settings.service.js';
import { storePrivateDocument, deletePrivateDocument } from '../services/storage.service.js';

/* ------------------------------------------------------------------ */
/* Donor registration & login                                          */
/* ------------------------------------------------------------------ */

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;
  const existing = await User.findOne({ email }).select('_id');
  if (existing) throw ApiError.conflict('An account with this email already exists. Try signing in instead.', 'EMAIL_TAKEN');

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, passwordHash, phone: phone || '', role: ROLES.DONOR });

  setAuthCookie(res, signAuthToken(user._id));
  const mail = welcomeEmail(user.name.split(' ')[0], 'donor');
  sendEmail({ to: user.email, ...mail }).catch(() => {});

  return created(res, { user: serializeUser(user) }, { message: 'Welcome to WearAgain! Your donor account is ready.' });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  const matches = await user.comparePassword(password);
  if (!matches) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  if (!user.isActive) {
    throw new ApiError(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated. Please contact support for assistance.');
  }

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  let ngo = null;
  if (user.role === ROLES.NGO) ngo = await Ngo.findOne({ user: user._id });

  setAuthCookie(res, signAuthToken(user._id));
  return ok(res, { user: serializeUser(user, ngo) }, { message: `Welcome back, ${user.name.split(' ')[0]}!` });
});

export const logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  return ok(res, null, { message: 'You have been signed out.' });
});

export const me = asyncHandler(async (req, res) => {
  let ngo = null;
  if (req.user.role === ROLES.NGO) ngo = await Ngo.findOne({ user: req.user._id });
  return ok(res, { user: serializeUser(req.user, ngo) });
});

/* ------------------------------------------------------------------ */
/* NGO registration                                                    */
/* ------------------------------------------------------------------ */

async function uniqueNgoSlug(orgName) {
  const base = slugify(orgName) || 'ngo';
  let candidate = base;
  for (let i = 2; i < 200; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const exists = await Ngo.exists({ slug: candidate });
    if (!exists) return candidate;
    candidate = `${base}-${i}`;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export const registerNgo = asyncHandler(async (req, res) => {
  const body = parseOrThrow(registerNgoSchema.body, req.body);
  const files = Array.isArray(req.files) ? req.files : [];
  const fieldErrors = [];
  if (files.length === 0) fieldErrors.push({ field: 'documents', message: 'Upload at least one verification document.' });

  const docTypes = tryParseJson(req.body.docTypes, []);
  const requirementsRaw = tryParseJson(req.body.requirements, []);
  const focusAreas = tryParseJson(req.body.focusAreas, []);
  const serviceAreas = tryParseJson(req.body.serviceAreas, []);

  const activeCategories = await getActiveCategoryNames();
  const parsedRequirements = [];
  if (!Array.isArray(requirementsRaw) || requirementsRaw.length === 0) {
    fieldErrors.push({ field: 'requirements', message: 'Add at least one clothing requirement.' });
  } else {
    requirementsRaw.slice(0, 12).forEach((raw, index) => {
      const result = requirementBody.safeParse(raw);
      if (!result.success) {
        fieldErrors.push({ field: `requirements.${index}`, message: result.error.issues[0]?.message || 'Invalid requirement' });
      } else if (!activeCategories.includes(result.data.category)) {
        fieldErrors.push({ field: `requirements.${index}.category`, message: `"${result.data.category}" is not an active category.` });
      } else {
        parsedRequirements.push(result.data);
      }
    });
  }
  if (fieldErrors.length) throw ApiError.validation(fieldErrors);

  const existing = await User.findOne({ email: body.email }).select('_id');
  if (existing) throw ApiError.conflict('An account with this email already exists. Try signing in instead.', 'EMAIL_TAKEN');

  const storedFiles = [];
  let user = null;
  let ngo = null;
  try {
    // Store documents privately first so a storage failure aborts before any DB writes.
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      // eslint-disable-next-line no-await-in-loop
      const stored = await storePrivateDocument(file.buffer, { mimeType: file.mimetype, originalName: file.originalname });
      storedFiles.push({ file, stored, type: DOC_TYPES.includes(docTypes[i]) ? docTypes[i] : 'other' });
    }

    const passwordHash = await User.hashPassword(body.password);
    user = await User.create({
      name: body.contactPerson,
      email: body.email,
      passwordHash,
      phone: body.phone,
      role: ROLES.NGO,
    });

    const cityInfo = findCity(body.city, body.state);
    const state = body.state || cityInfo?.state || '';
    const slug = await uniqueNgoSlug(body.orgName);
    const foundedYear = body.foundedYear ? Number(body.foundedYear) : undefined;

    ngo = await Ngo.create({
      user: user._id,
      orgName: body.orgName,
      slug,
      regNumber: body.regNumber,
      regType: body.regType,
      contactPerson: body.contactPerson,
      email: body.email,
      phone: body.phone,
      website: body.website ? (/^https?:\/\//i.test(body.website) ? body.website : `https://${body.website}`) : '',
      foundedYear: Number.isFinite(foundedYear) && foundedYear > 1899 ? foundedYear : undefined,
      description: body.description,
      address: {
        line1: body.addressLine1,
        line2: body.addressLine2 || '',
        city: body.city,
        state,
        pincode: body.pincode || '',
      },
      location: { city: body.city, state, lat: cityInfo?.lat, lng: cityInfo?.lng },
      focusAreas: Array.isArray(focusAreas) ? focusAreas.map(String).slice(0, 12) : [],
      serviceAreas: Array.isArray(serviceAreas) && serviceAreas.length ? serviceAreas.map(String).slice(0, 20) : [body.city],
      status: NGO_STATUS.PENDING,
    });

    const docIds = [];
    for (const entry of storedFiles) {
      // eslint-disable-next-line no-await-in-loop
      const doc = await NgoDocument.create({
        ngo: ngo._id,
        uploadedBy: user._id,
        type: entry.type,
        title: `${entry.type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} — ${entry.file.originalname}`.slice(0, 120),
        fileName: entry.file.originalname.slice(0, 180),
        mimeType: entry.file.mimetype,
        size: entry.file.size,
        storage: entry.stored.storage,
        filePath: entry.stored.filePath,
        publicId: entry.stored.publicId,
      });
      docIds.push(doc._id);
    }
    ngo.documents = docIds;
    await ngo.save();

    await NgoRequirement.insertMany(
      parsedRequirements.map((r) => ({
        ngo: ngo._id,
        category: r.category,
        itemType: r.itemType || '',
        sizes: r.sizes || [],
        quantityNeeded: r.quantityNeeded,
        urgency: r.urgency,
        description: r.description || '',
        status: 'active',
        createdBy: user._id,
      })),
    );

    setAuthCookie(res, signAuthToken(user._id));
    sendEmail({ to: user.email, ...welcomeEmail(user.name.split(' ')[0], 'ngo') }).catch(() => {});
    await notifyAdmins({
      type: 'ngo_verification',
      title: 'New NGO application awaiting verification',
      message: `${ngo.orgName} (${body.city}) submitted an application with ${files.length} document${files.length === 1 ? '' : 's'} for review.`,
      link: '/admin/verification',
      meta: { ngoId: String(ngo._id) },
    });

    const populatedNgo = await Ngo.findById(ngo._id).populate('documents');
    return created(
      res,
      { user: serializeUser(user, populatedNgo) },
      { message: 'Application submitted. Your organisation is pending admin verification.' },
    );
  } catch (err) {
    // Roll back partial writes so a failed application never leaves orphaned accounts.
    try {
      if (ngo) {
        await NgoRequirement.deleteMany({ ngo: ngo._id });
        await NgoDocument.deleteMany({ ngo: ngo._id });
        await Ngo.deleteOne({ _id: ngo._id });
      }
      if (user) await User.deleteOne({ _id: user._id });
    } catch {
      /* best effort */
    }
    for (const entry of storedFiles) {
      // eslint-disable-next-line no-await-in-loop
      await deletePrivateDocument({ storage: entry.stored.storage, publicId: entry.stored.publicId, filePath: entry.stored.filePath, mimeType: entry.file.mimetype });
    }
    throw err;
  }
});

/* ------------------------------------------------------------------ */
/* Password reset                                                      */
/* ------------------------------------------------------------------ */

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const generic = 'If an account exists for that email, we have sent a password reset link. Please check your inbox.';
  const user = await User.findOne({ email, isActive: true });
  if (!user) return ok(res, {}, { message: generic });

  await PasswordResetToken.deleteMany({ user: user._id, usedAt: null });
  const rawToken = randomToken(32);
  await PasswordResetToken.create({
    user: user._id,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  const resetUrl = `${env.clientUrl}/reset-password?token=${rawToken}`;
  const mail = resetPasswordEmail(user.name.split(' ')[0], resetUrl);
  const delivery = await sendEmail({ to: user.email, ...mail });

  const data = { emailSent: Boolean(delivery.sent) };
  // Development convenience only: when SMTP is not configured, surface the link in the API
  // response so the flow can be completed locally. Never exposed in production.
  if (!delivery.sent && !env.isProd) data.devResetUrl = resetUrl;

  return ok(res, data, { message: generic });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const invalid = () => new ApiError(400, 'INVALID_RESET_TOKEN', 'This reset link is invalid or has expired. Please request a new one.');

  const record = await PasswordResetToken.findOne({ tokenHash: hashToken(token), usedAt: null, expiresAt: { $gt: new Date() } });
  if (!record) throw invalid();

  const user = await User.findById(record.user);
  if (!user || !user.isActive) throw invalid();

  user.passwordHash = await User.hashPassword(password);
  await user.save();
  record.usedAt = new Date();
  await record.save();
  await PasswordResetToken.updateMany({ user: user._id, _id: { $ne: record._id }, usedAt: null }, { $set: { usedAt: new Date() } });

  return ok(res, {}, { message: 'Your password has been updated. You can now sign in with your new password.' });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  const matches = await user.comparePassword(currentPassword);
  if (!matches) throw ApiError.validation([{ field: 'currentPassword', message: 'Your current password is incorrect.' }]);
  if (currentPassword === newPassword) {
    throw ApiError.validation([{ field: 'newPassword', message: 'Choose a password that is different from your current one.' }]);
  }
  user.passwordHash = await User.hashPassword(newPassword);
  await user.save();
  await PasswordResetToken.updateMany({ user: user._id, usedAt: null }, { $set: { usedAt: new Date() } });
  sendEmail({
    to: user.email,
    subject: 'Your WearAgain password was changed',
    text: `Hi ${user.name.split(' ')[0]}, your WearAgain password was just changed. If this wasn't you, reset your password immediately and contact support.`,
  }).catch(() => {});
  return ok(res, {}, { message: 'Password updated successfully.' });
});
