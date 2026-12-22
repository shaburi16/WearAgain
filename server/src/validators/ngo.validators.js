import { z } from 'zod';
import { PICKUP_SLOTS, URGENCY_LEVELS } from '../config/constants.js';
import { dateString, objectId, optionalPhoneField, paginationFields } from './common.js';

const sizeList = z.array(z.string().trim().min(1).max(30)).max(16).optional().default([]);

export const requirementBody = z.object({
  category: z.string().trim().min(2, 'Category is required').max(60),
  itemType: z.string().trim().max(100).optional().default(''),
  sizes: sizeList,
  quantityNeeded: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(100000),
  urgency: z.enum(URGENCY_LEVELS, { errorMap: () => ({ message: 'Choose an urgency level' }) }).optional().default('medium'),
  description: z.string().trim().max(600).optional().default(''),
  status: z.enum(['active', 'paused']).optional(),
});

export const createRequirementSchema = { body: requirementBody };
export const updateRequirementSchema = {
  params: z.object({ id: objectId }),
  body: requirementBody.partial(),
};

export const ngoDonationIdParams = { params: z.object({ id: objectId }) };
export const ngoRecordIdParams = { params: z.object({ id: objectId }) };

export const acceptDonationSchema = {
  ...ngoDonationIdParams,
  body: z.object({
    pickupDate: dateString('pickup date'),
    slot: z.enum(PICKUP_SLOTS, { errorMap: () => ({ message: 'Choose a valid pickup slot' }) }),
    note: z.string().trim().max(500).optional().default(''),
  }),
};

export const rejectDonationSchema = {
  ...ngoDonationIdParams,
  body: z.object({ reason: z.string().trim().min(5, 'Please give a short reason (at least 5 characters)').max(500) }),
};

export const requestInfoSchema = {
  ...ngoDonationIdParams,
  body: z.object({ message: z.string().trim().min(5, 'Please write a short message').max(600) }),
};

export const reschedulePickupSchema = {
  ...ngoRecordIdParams,
  body: z.object({
    scheduledDate: dateString('pickup date'),
    slot: z.enum(PICKUP_SLOTS, { errorMap: () => ({ message: 'Choose a valid pickup slot' }) }),
    note: z.string().trim().max(400).optional().default(''),
  }),
};

export const completePickupSchema = {
  ...ngoRecordIdParams,
  body: z.object({
    collectedQuantity: z.coerce.number().int().min(0).max(10000).optional(),
    notes: z.string().trim().max(500).optional().default(''),
  }),
};

export const deliverSchema = {
  ...ngoRecordIdParams,
  body: z.object({
    receivedBy: z.string().trim().max(80).optional().default(''),
    receivedQuantity: z.coerce.number().int().min(0).max(10000).optional(),
    notes: z.string().trim().max(500).optional().default(''),
  }),
};

export const deliveryIdParams = { params: z.object({ id: objectId }) };

export const distributionItemSchema = z.object({
  category: z.string().trim().min(2).max(60),
  type: z.string().trim().max(80).optional().default(''),
  size: z.string().trim().max(30).optional().default(''),
  quantity: z.coerce.number().int().min(1).max(10000),
});

export const createDistributionSchema = {
  body: z.object({
    items: z.array(distributionItemSchema).min(1, 'Add at least one distributed item').max(30),
    distributionDate: dateString('distribution date'),
    beneficiaryGroup: z.string().trim().min(3, 'Describe the beneficiary group').max(160),
    beneficiaryCount: z.coerce.number().int().min(0).max(100000).optional().default(0),
    location: z.string().trim().min(2, 'Location is required').max(160),
    notes: z.string().trim().max(1000).optional().default(''),
    donationId: z.union([objectId, z.literal('')]).optional(),
  }),
};

export const updateDistributionSchema = {
  params: z.object({ id: objectId }),
  body: createDistributionSchema.body,
};

export const ngoListQuery = {
  query: z.object({
    ...paginationFields,
    scope: z.enum(['incoming', 'matched', 'accepted', 'history', 'all']).optional().default('all'),
    status: z.string().trim().max(40).optional(),
    search: z.string().trim().max(80).optional(),
  }),
};

export const ngoPickupsQuery = {
  query: z.object({
    ...paginationFields,
    state: z.enum(['upcoming', 'completed', 'all']).optional().default('all'),
    search: z.string().trim().max(80).optional(),
  }),
};

export const updateNgoProfileSchema = {
  body: z.object({
    orgName: z.string().trim().min(3).max(140).optional(),
    regType: z.string().trim().max(40).optional(),
    contactPerson: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid phone number').optional(),
    website: z.string().trim().max(200).optional(),
    foundedYear: z.coerce.number().int().min(1900).max(new Date().getFullYear()).optional().or(z.literal('')),
    description: z.string().trim().min(40, 'Description must be at least 40 characters').max(3000).optional(),
    address: z
      .object({
        line1: z.string().trim().min(4).max(200),
        line2: z.string().trim().max(200).optional().default(''),
        city: z.string().trim().min(2).max(60),
        state: z.string().trim().max(60).optional().default(''),
        pincode: z.string().trim().max(10).optional().default(''),
      })
      .optional(),
    focusAreas: z.array(z.string().trim().min(1).max(50)).max(12).optional(),
    serviceAreas: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    operatingDays: z.array(z.string().trim().min(2).max(5)).max(7).optional(),
    capacity: z.object({ maxOpenDonations: z.coerce.number().int().min(1).max(100) }).optional(),
    acceptingDonations: z.boolean().optional(),
  }),
};
