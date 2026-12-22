import { z } from 'zod';
import { CONDITIONS, PICKUP_SLOTS, URGENCY_LEVELS, DONATION_STATUS_LIST } from '../config/constants.js';
import { dateString, objectId, paginationFields } from './common.js';

export const clothingImageSchema = z.object({
  url: z.string().trim().min(1).max(600),
  publicId: z.string().trim().max(300).optional().default(''),
  storage: z.enum(['local', 'cloudinary']).optional().default('local'),
});

export const aiScanSummarySchema = z
  .object({
    scanId: objectId.optional(),
    provider: z.string().max(20).optional().default(''),
    category: z.string().max(60).optional().default(''),
    type: z.string().max(80).optional().default(''),
    color: z.string().max(40).optional().default(''),
    condition: z.string().max(30).optional().default(''),
    confidence: z.number().min(0).max(1).optional().default(0),
    details: z.array(z.string().max(140)).max(6).optional().default([]),
    applied: z.boolean().optional().default(false),
  })
  .optional();

export const clothingItemSchema = z.object({
  category: z.string().trim().min(2, 'Category is required').max(60),
  type: z.string().trim().min(2, 'Clothing type is required').max(80),
  size: z.string().trim().min(1, 'Size is required').max(30),
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(500),
  condition: z.enum(CONDITIONS, { errorMap: () => ({ message: 'Choose a valid condition' }) }),
  color: z.string().trim().max(40).optional().default(''),
  description: z.string().trim().max(600).optional().default(''),
  images: z.array(clothingImageSchema).max(4, 'You can upload up to 4 images per item').optional().default([]),
  aiScan: aiScanSummarySchema,
});

export const createDonationSchema = {
  body: z.object({
    items: z.array(clothingItemSchema).min(1, 'Add at least one clothing item').max(20, 'Too many items in one donation'),
    pickupAddress: z.object({
      label: z.string().trim().max(40).optional().default('Home'),
      line1: z.string().trim().min(4, 'Pickup address is required').max(200),
      line2: z.string().trim().max(200).optional().default(''),
      city: z.string().trim().min(2, 'City is required').max(60),
      state: z.string().trim().max(60).optional().default(''),
      pincode: z
        .string()
        .trim()
        .max(10)
        .regex(/^[0-9A-Za-z -]*$/, 'Enter a valid PIN code')
        .optional()
        .default(''),
    }),
    preferredPickupDate: dateString('pickup date'),
    preferredPickupSlot: z.enum(PICKUP_SLOTS, { errorMap: () => ({ message: 'Choose a valid pickup slot' }) }),
    instructions: z.string().trim().max(1000).optional().default(''),
    saveAsDraft: z.boolean().optional().default(false),
  }),
};

export const updateDraftSchema = {
  params: z.object({ id: objectId }),
  body: createDonationSchema.body
    .partial()
    .omit({ saveAsDraft: true })
    .refine((data) => Object.keys(data).length > 0, { message: 'Provide at least one field to update.' }),
};

export const donationIdParams = { params: z.object({ id: objectId }) };

export const listDonationsQuery = {
  query: z.object({
    ...paginationFields,
    status: z.enum([...DONATION_STATUS_LIST, 'active', 'history']).optional(),
    search: z.string().trim().max(80).optional(),
    sort: z.enum(['newest', 'oldest', 'quantity']).optional().default('newest'),
  }),
};

export const infoResponseSchema = {
  ...donationIdParams,
  body: z.object({ message: z.string().trim().min(2, 'Please write a short reply').max(800) }),
};

export const cancelDonationSchema = {
  ...donationIdParams,
  body: z.object({ reason: z.string().trim().max(300).optional().default('') }),
};

export const scanImageBody = z.object({}).optional();
