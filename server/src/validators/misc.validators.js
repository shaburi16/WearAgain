import { z } from 'zod';
import { emailField, objectId, optionalPhoneField, addressSchema } from './common.js';

export const updateProfileSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    email: emailField.optional(),
    phone: optionalPhoneField,
    preferences: z
      .object({
        emailNotifications: z.boolean().optional(),
        pickupReminders: z.boolean().optional(),
        productUpdates: z.boolean().optional(),
      })
      .optional(),
  }),
};

export const updateAddressesSchema = {
  body: z.object({
    addresses: z.array(addressSchema.omit({ isDefault: true }).extend({ isDefault: z.boolean().optional() })).max(8, 'You can save up to 8 addresses'),
  }),
};

export const ngoListQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
    search: z.string().trim().max(80).optional(),
    city: z.string().trim().max(60).optional(),
    category: z.string().trim().max(60).optional(),
  }),
};

export const notificationIdParams = { params: z.object({ id: objectId }) };

export const chatSchema = {
  body: z.object({
    message: z.string().trim().min(1, 'Please type a message').max(1000, 'Message is too long'),
    sessionId: z.string().trim().max(80).optional(),
    pageContext: z.string().trim().max(60).optional().default(''),
  }),
};

export const feedbackCreateSchema = {
  body: z.object({
    subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(140),
    category: z.enum(['support', 'bug', 'feedback', 'complaint']).optional().default('support'),
    message: z.string().trim().min(10, 'Please share a little more detail (at least 10 characters)').max(2000),
  }),
};

export const feedbackIdParams = { params: z.object({ id: objectId }) };

export const feedbackUpdateSchema = {
  ...feedbackIdParams,
  body: z.object({
    status: z.enum(['open', 'in_review', 'resolved', 'closed']),
    adminResponse: z.string().trim().max(2000).optional().default(''),
  }),
};
