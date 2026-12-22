import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { NGO_STATUS, ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { Ngo } from '../models/Ngo.js';
import { ApiError } from '../utils/errors.js';
import { asyncHandler } from '../utils/response.js';

export function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) return header.slice(7).trim();
  if (req.cookies && req.cookies[env.cookieName]) return req.cookies[env.cookieName];
  return null;
}

async function resolveUserFromToken(token) {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.', 'SESSION_EXPIRED');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('This account no longer exists.', 'ACCOUNT_MISSING');
  return user;
}

/** Require a valid session. Loads the user from DB on every request so deactivation is immediate. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized();
  const user = await resolveUserFromToken(token);
  if (!user.isActive) {
    throw new ApiError(403, 'ACCOUNT_DEACTIVATED', 'Your account has been deactivated. Please contact support for assistance.');
  }
  req.user = user;
  next();
});

/** Attach req.user when a valid token is present, otherwise continue as a guest. */
export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const user = await resolveUserFromToken(token);
    req.user = user && user.isActive ? user : null;
  } catch {
    req.user = null;
  }
  next();
});

/** Role-based access control. Must run after requireAuth. */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('Your account role does not have access to this resource.', 'ROLE_FORBIDDEN'));
    }
    return next();
  };
}

/**
 * NGO accounts can only perform operational actions once an admin has verified them.
 * Pending / rejected / suspended NGOs can still read their profile and notifications.
 */
export const requireVerifiedNgo = asyncHandler(async (req, _res, next) => {
  const ngo = await Ngo.findOne({ user: req.user._id });
  if (!ngo) throw new ApiError(403, 'NGO_MISSING', 'No organisation profile is linked to this account.');
  if (ngo.status === NGO_STATUS.PENDING) {
    throw new ApiError(403, 'NGO_PENDING', 'Your organisation is awaiting admin verification. You can update your profile while you wait.');
  }
  if (ngo.status === NGO_STATUS.REJECTED) {
    throw new ApiError(403, 'NGO_REJECTED', `Your application was not approved. ${ngo.statusReason || 'Please review the feedback and resubmit your documents.'}`);
  }
  if (ngo.status === NGO_STATUS.SUSPENDED) {
    throw new ApiError(403, 'NGO_SUSPENDED', 'Your organisation account is currently suspended. Please contact the WearAgain team.');
  }
  req.ngo = ngo;
  next();
});

export const ROLES_ONLY = {
  donor: requireRole(ROLES.DONOR),
  ngo: [requireRole(ROLES.NGO), requireVerifiedNgo],
  admin: requireRole(ROLES.ADMIN),
};
