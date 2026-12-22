import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const emailField = z.string().trim().toLowerCase().max(120, 'Email is too long').email('Enter a valid email address');

export const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/\d/, 'Password must include at least one number');

export const phoneField = z
  .string()
  .trim()
  .max(20, 'Phone number is too long')
  .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number');

export const optionalPhoneField = z.union([phoneField, z.literal('')]).optional();

export const optionalString = (max = 200) => z.string().trim().max(max, `Must be at most ${max} characters`).optional();

export const dateString = (label = 'date') =>
  z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), `Enter a valid ${label}`);

export const paginationFields = {
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
};

export const addressSchema = z.object({
  label: z.string().trim().max(40).optional().default('Home'),
  line1: z.string().trim().min(4, 'Address line 1 is required').max(200),
  line2: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().min(2, 'City is required').max(60),
  state: z.string().trim().max(60).optional().default(''),
  pincode: z
    .string()
    .trim()
    .max(10)
    .regex(/^[0-9A-Za-z -]*$/, 'Enter a valid PIN / postal code')
    .optional()
    .default(''),
  isDefault: z.boolean().optional(),
});

export const emptyToUndefined = (v) => (v === '' || v === null ? undefined : v);
