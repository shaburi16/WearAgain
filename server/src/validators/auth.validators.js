import { z } from 'zod';
import { emailField, passwordField, optionalPhoneField } from './common.js';

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: emailField,
    password: passwordField,
    phone: optionalPhoneField,
  }),
};

export const loginSchema = {
  body: z.object({
    email: emailField,
    password: z.string().min(1, 'Password is required').max(100),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({ email: emailField }),
};

export const resetPasswordSchema = {
  body: z.object({
    token: z.string().min(20, 'Reset token is invalid').max(200),
    password: passwordField,
  }),
};

export const changePasswordSchema = {
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required').max(100),
    newPassword: passwordField,
  }),
};

/**
 * NGO registration arrives as multipart/form-data (documents + fields), so every
 * value is a string here. JSON-encoded arrays are parsed in the controller.
 */
export const registerNgoSchema = {
  body: z.object({
    orgName: z.string().trim().min(3, 'Organisation name must be at least 3 characters').max(140),
    regNumber: z.string().trim().min(3, 'Registration number is required').max(60),
    regType: z.string().trim().min(2).max(40),
    contactPerson: z.string().trim().min(2, 'Contact person is required').max(100),
    email: emailField,
    password: passwordField,
    phone: z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number'),
    website: z.string().trim().max(200).optional().default(''),
    foundedYear: z.string().trim().optional().default(''),
    description: z.string().trim().min(40, 'Please describe your organisation in at least 40 characters').max(3000),
    addressLine1: z.string().trim().min(4, 'Address is required').max(200),
    addressLine2: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().min(2, 'City is required').max(60),
    state: z.string().trim().max(60).optional().default(''),
    pincode: z
      .string()
      .trim()
      .regex(/^[0-9]{4,8}$/, 'Enter a valid PIN code')
      .optional()
      .or(z.literal('')),
  }),
};
