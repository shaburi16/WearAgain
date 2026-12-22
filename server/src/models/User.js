import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES } from '../config/constants.js';

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 40, default: 'Home' },
    line1: { type: String, trim: true, maxlength: 160, required: true },
    line2: { type: String, trim: true, maxlength: 160, default: '' },
    city: { type: String, trim: true, maxlength: 60, required: true },
    state: { type: String, trim: true, maxlength: 60, default: '' },
    pincode: { type: String, trim: true, maxlength: 10, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    role: { type: String, enum: Object.values(ROLES), default: ROLES.DONOR, index: true },
    avatar: {
      url: { type: String, default: '' },
      publicId: { type: String, default: '' },
      storage: { type: String, default: 'local' },
    },
    isActive: { type: Boolean, default: true },
    deactivationReason: { type: String, default: '' },
    preferences: {
      emailNotifications: { type: Boolean, default: true },
      pickupReminders: { type: Boolean, default: true },
      productUpdates: { type: Boolean, default: false },
    },
    addresses: { type: [addressSchema], default: [] },
    lastLoginAt: { type: Date },
    isDemo: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        delete ret.id;
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

userSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.statics.hashPassword = function hashPassword(plain) {
  return bcrypt.hash(plain, 12);
};

userSchema.virtual('initials').get(function initials() {
  return this.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
});

export const User = mongoose.model('User', userSchema);
export default User;
