import { z } from 'zod';
import { PICKUP_SLOTS, DONATION_STATUS_LIST } from '../config/constants.js';
import { dateString, objectId, paginationFields } from './common.js';

const reasonBody = z.object({ reason: z.string().trim().min(3, 'Please provide a short reason').max(600) });

export const adminListsQuery = {
  query: z.object({
    ...paginationFields,
    search: z.string().trim().max(80).optional(),
    status: z.string().trim().max(30).optional(),
    role: z.enum(['donor', 'ngo', 'admin']).optional(),
    city: z.string().trim().max(60).optional(),
    category: z.string().trim().max(60).optional(),
    flagged: z.enum(['true', 'false']).optional(),
    scope: z.enum(['auto', 'manual', 'unmatched', 'awaiting', 'accepted', 'rejected', 'overridden', 'all']).optional(),
    from: z.string().trim().max(30).optional(),
    to: z.string().trim().max(30).optional(),
  }),
};

export const idParams = { params: z.object({ id: objectId }) };
export const docParams = { params: z.object({ id: objectId, docId: objectId }) };

export const updateUserStatusSchema = {
  ...idParams,
  body: z.object({
    isActive: z.boolean(),
    reason: z.string().trim().max(500).optional().default(''),
  }),
};

export const rejectNgoSchema = { ...idParams, body: reasonBody };
export const suspendNgoSchema = { ...idParams, body: reasonBody };

export const updateDonationStatusSchema = {
  ...idParams,
  body: z.object({
    status: z.enum(['under_review', 'cancelled', 'rejected'], {
      errorMap: () => ({ message: 'Admins can move a donation to Under Review, Rejected or Cancelled from this action.' }),
    }),
    note: z.string().trim().max(600).optional().default(''),
  }),
};

export const flagDonationSchema = {
  ...idParams,
  body: z.object({
    flagged: z.boolean(),
    reason: z.string().trim().max(500).optional().default(''),
  }),
};

export const assignNgoSchema = {
  ...idParams,
  body: z.object({
    ngoId: objectId,
    note: z.string().trim().min(3, 'Add a short note for the audit trail').max(600),
  }),
};

export const adminReschedulePickupSchema = {
  ...idParams,
  body: z.object({
    scheduledDate: dateString('pickup date'),
    slot: z.enum(PICKUP_SLOTS, { errorMap: () => ({ message: 'Choose a valid pickup slot' }) }),
    note: z.string().trim().min(3, 'Add a short note for the audit trail').max(400),
  }),
};

export const adminDeliveryUpdateSchema = {
  ...idParams,
  body: z.object({
    status: z.enum(['pending', 'in_transit', 'delivered', 'issue'], {
      errorMap: () => ({ message: 'Choose a valid delivery status' }),
    }),
    note: z.string().trim().min(3, 'Add a short note for the audit trail').max(500),
  }),
};

export const broadcastSchema = {
  body: z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
    message: z.string().trim().min(10, 'Message must be at least 10 characters').max(1000),
    audience: z.enum(['all', 'donors', 'ngos', 'verified_ngos']),
  }),
};

export const categoryCreateSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Category name is required').max(60),
    description: z.string().trim().max(300).optional().default(''),
    active: z.boolean().optional().default(true),
  }),
};

export const categoryUpdateSchema = {
  params: z.object({ slug: z.string().trim().min(2).max(80) }),
  body: z.object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(300).optional(),
    active: z.boolean().optional(),
  }),
};

export const settingsUpdateSchema = {
  body: z.object({
    platformName: z.string().trim().min(2).max(80).optional(),
    tagline: z.string().trim().max(160).optional(),
    supportEmail: z.string().trim().email('Enter a valid support email').max(120).optional(),
    supportPhone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(240).optional(),
    socials: z
      .object({
        instagram: z.string().trim().max(240).optional(),
        linkedin: z.string().trim().max(240).optional(),
        x: z.string().trim().max(240).optional(),
      })
      .optional(),
    donation: z
      .object({
        maxItemsPerDonation: z.coerce.number().int().min(1).max(50).optional(),
        maxImagesPerItem: z.coerce.number().int().min(1).max(8).optional(),
        autoMatchThreshold: z.coerce.number().min(0).max(100).optional(),
        minRecommendationScore: z.coerce.number().min(0).max(100).optional(),
        minPickupLeadDays: z.coerce.number().int().min(0).max(14).optional(),
        maxPickupLeadDays: z.coerce.number().int().min(1).max(90).optional(),
      })
      .optional(),
    notifications: z
      .object({
        emailOnMatch: z.boolean().optional(),
        emailOnPickup: z.boolean().optional(),
        emailOnStatusChange: z.boolean().optional(),
        broadcastEnabled: z.boolean().optional(),
      })
      .optional(),
    policies: z
      .object({
        donationGuidelines: z.string().trim().min(20).max(6000).optional(),
        privacyPolicy: z.string().trim().min(20).max(6000).optional(),
        termsOfService: z.string().trim().min(20).max(6000).optional(),
      })
      .optional(),
  }),
};

export const reportQuery = {
  query: z.object({
    type: z.enum(['donations', 'ngos', 'users', 'categories', 'monthly']).optional().default('donations'),
    from: z.string().trim().max(30).optional(),
    to: z.string().trim().max(30).optional(),
    format: z.enum(['json', 'csv']).optional().default('json'),
  }),
};

export const donationStatusFilter = z.enum([...DONATION_STATUS_LIST]).optional();

export const reviewNgoDocumentSchema = {
  ...docParams,
  body: z.object({
    status: z.enum(['pending', 'verified', 'rejected'], { errorMap: () => ({ message: 'Choose pending, verified or rejected.' }) }),
    reviewNote: z.string().trim().max(500).optional().default(''),
  }),
};

export const adminLogsQuery = {
  query: z.object({
    ...paginationFields,
    search: z.string().trim().max(80).optional(),
    action: z.string().trim().max(60).optional(),
  }),
};

export const feedbackListQuery = {
  query: z.object({
    ...paginationFields,
    status: z.enum(['open', 'in_review', 'resolved', 'closed']).optional(),
    category: z.enum(['support', 'bug', 'feedback', 'complaint']).optional(),
    search: z.string().trim().max(80).optional(),
  }),
};

export const adminPickupsQuery = {
  query: z.object({
    ...paginationFields,
    status: z.string().trim().max(30).optional(),
    search: z.string().trim().max(80).optional(),
  }),
};
