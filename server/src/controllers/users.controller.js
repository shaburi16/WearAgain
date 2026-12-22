import { User } from '../models/User.js';
import { Ngo } from '../models/Ngo.js';
import { ROLES, findCity } from '../config/constants.js';
import { asyncHandler, ok } from '../utils/response.js';
import { ApiError } from '../utils/errors.js';
import { serializeUser } from '../utils/serializers.js';
import { storeImage, deleteImage } from '../services/storage.service.js';

/** GET /api/users/me */
export const getProfile = asyncHandler(async (req, res) => {
  let ngo = null;
  if (req.user.role === ROLES.NGO) ngo = await Ngo.findOne({ user: req.user._id }).populate('documents');
  return ok(res, { user: serializeUser(req.user, ngo) });
});

/** PATCH /api/users/me */
export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const { name, email, phone, preferences } = req.body;

  if (email && email !== user.email) {
    const taken = await User.findOne({ email, _id: { $ne: user._id } }).select('_id');
    if (taken) throw ApiError.conflict('That email is already used by another account.', 'EMAIL_TAKEN');
    user.email = email;
  }
  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone || '';
  if (preferences) {
    user.preferences = {
      emailNotifications: preferences.emailNotifications ?? user.preferences?.emailNotifications ?? true,
      pickupReminders: preferences.pickupReminders ?? user.preferences?.pickupReminders ?? true,
      productUpdates: preferences.productUpdates ?? user.preferences?.productUpdates ?? false,
    };
  }
  await user.save();

  let ngo = null;
  if (user.role === ROLES.NGO) ngo = await Ngo.findOne({ user: user._id }).populate('documents');
  return ok(res, { user: serializeUser(user, ngo) }, { message: 'Profile updated.' });
});

/** PUT /api/users/me/addresses */
export const updateAddresses = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  const incoming = req.body.addresses || [];
  const cleaned = incoming.map((addr, index) => ({
    label: addr.label || 'Home',
    line1: addr.line1,
    line2: addr.line2 || '',
    city: addr.city,
    state: addr.state || findCity(addr.city)?.state || '',
    pincode: addr.pincode || '',
    isDefault: index === 0 ? true : Boolean(addr.isDefault) && !incoming.slice(0, index).some((a) => a.isDefault),
  }));
  if (cleaned.length && !cleaned.some((a) => a.isDefault)) cleaned[0].isDefault = true;
  user.addresses = cleaned;
  await user.save();
  return ok(res, { user: serializeUser(user) }, { message: 'Saved addresses updated.' });
});

/** POST /api/users/me/avatar */
export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.validation([{ field: 'avatar', message: 'Choose an image to upload.' }]);
  const user = await User.findById(req.user._id);
  const previous = user.avatar?.url ? { ...user.avatar.toObject() } : null;

  const stored = await storeImage(req.file.buffer, { mimeType: req.file.mimetype, folder: 'avatars', originalName: req.file.originalname });
  user.avatar = { url: stored.url, publicId: stored.publicId, storage: stored.storage };
  await user.save();

  if (previous?.url) {
    deleteImage(previous).catch(() => {});
  }
  return ok(res, { user: serializeUser(user) }, { message: 'Profile photo updated.' });
});
