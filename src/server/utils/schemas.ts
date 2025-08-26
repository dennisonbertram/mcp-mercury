/**
 * Zod Validation Schemas for Mercury API
 * Purpose: Comprehensive validation schemas for all Mercury API inputs and outputs
 * These schemas ensure data integrity and provide clear validation errors
 */

import { z } from 'zod';

/**
 * Account status enum
 */
export const AccountStatusSchema = z.enum(['active', 'deleted', 'pending', 'archived']);

/**
 * Account type enum
 */
export const AccountTypeSchema = z.enum(['mercury', 'external', 'recipient']);

/**
 * Payment method enum
 */
export const PaymentMethodSchema = z.enum(['ach', 'electronic', 'wire', 'check', 'domesticWire']);

/**
 * Electronic account type enum
 */
export const ElectronicAccountTypeSchema = z.enum([
  'businessChecking',
  'personalChecking',
  'savings'
]);

/**
 * Card network enum
 */
export const CardNetworkSchema = z.enum(['visa', 'mastercard']);

/**
 * Card status enum
 */
export const CardStatusSchema = z.enum([
  'active',
  'frozen',
  'cancelled',
  'inactive',
  'locked',
  'expired'
]);

/**
 * Address schema for recipients
 */
export const AddressSchema = z.object({
  address1: z.string().min(1, 'Street address is required'),
  address2: z.string().optional(),
  city: z.string().min(1, 'City is required'),
  region: z.string().length(2, 'State/region must be 2 characters'),
  postalCode: z.string().regex(/^\d{5}(-\d{4})?$/, 'Invalid US postal code'),
  country: z.string().length(2, 'Country code must be 2 characters').optional().default('US'),
});

/**
 * Electronic routing information schema
 */
export const ElectronicRoutingInfoSchema = z.object({
  routingNumber: z.string().regex(/^\d{9}$/, 'Routing number must be 9 digits'),
  accountNumber: z.string().min(1, 'Account number is required'),
  electronicAccountType: ElectronicAccountTypeSchema,
  bankName: z.string().min(1, 'Bank name is required'),
  address: AddressSchema,
});

/**
 * Account schema
 */
export const AccountSchema = z.object({
  id: z.string().uuid('Account ID must be a valid UUID'),
  accountNumber: z.string(),
  routingNumber: z.string(),
  name: z.string(),
  status: AccountStatusSchema,
  type: AccountTypeSchema,
  kind: z.string(),
  availableBalance: z.number(),
  currentBalance: z.number(),
  createdAt: z.string().datetime(),
  canReceiveTransactions: z.boolean().nullable().optional(),
  nickname: z.string().nullable().optional(),
  legalBusinessName: z.string(),
});

/**
 * Recipient schema
 */
export const RecipientSchema = z.object({
  id: z.string().uuid('Recipient ID must be a valid UUID'),
  name: z.string().min(1, 'Recipient name is required'),
  status: z.literal('active'),
  nickname: z.string().optional(),
  contactEmail: z.string().email('Invalid contact email address'),
  isBusiness: z.boolean(),
  defaultAddress: AddressSchema,
  emails: z.array(z.string().email('Invalid email address')),
  defaultPaymentMethod: PaymentMethodSchema,
  dateLastPaid: z.string().datetime().nullable(),
  checkInfo: z.any().nullable(),
  internationalWireRoutingInfo: z.any().nullable(),
  domesticWireRoutingInfo: z.any().nullable(),
  electronicRoutingInfo: ElectronicRoutingInfoSchema.nullable().optional(),
});

/**
 * Card schema
 */
export const CardSchema = z.object({
  cardId: z.string(),
  createdAt: z.string().datetime(),
  lastFourDigits: z.string().regex(/^\d{4}$/, 'Must be 4 digits'),
  nameOnCard: z.string(),
  network: CardNetworkSchema,
  status: CardStatusSchema,
  physicalCardStatus: z.enum(['active', 'inactive', 'locked']),
});

/**
 * Payment request schema
 */
export const PaymentRequestSchema = z.object({
  recipientId: z.string().uuid('Recipient ID must be a valid UUID'),
  amount: z.number()
    .positive('Amount must be positive')
    .multipleOf(0.01, 'Amount must have at most 2 decimal places'),
  paymentMethod: PaymentMethodSchema,
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
  description: z.string().optional(),
});

/**
 * Create recipient request schema
 */
export const CreateRecipientRequestSchema = z.object({
  name: z.string().min(1, 'Recipient name is required'),
  emails: z.array(z.string().email('Invalid email address'))
    .min(1, 'At least one email is required'),
  paymentMethod: PaymentMethodSchema,
  electronicRoutingInfo: ElectronicRoutingInfoSchema.optional(),
  checkInfo: z.any().optional(),
  internationalWireRoutingInfo: z.any().optional(),
  domesticWireRoutingInfo: z.any().optional(),
});

/**
 * API response wrapper schemas
 */
export const AccountsResponseSchema = z.object({
  accounts: z.array(AccountSchema),
});

export const RecipientsResponseSchema = z.object({
  recipients: z.array(RecipientSchema),
  total: z.number(),
});

export const CardsResponseSchema = z.object({
  cards: z.array(CardSchema),
});

/**
 * Utility function to validate and parse data with a schema
 */
export function validateWithSchema<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): T {
  const result = schema.safeParse(data);
  
  if (!result.success) {
    const errors = result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
    throw new Error(`Validation failed: ${errors.join(', ')}`);
  }
  
  return result.data;
}

/**
 * Type exports for use throughout the application
 */
export type Account = z.infer<typeof AccountSchema>;
export type Recipient = z.infer<typeof RecipientSchema>;
export type Card = z.infer<typeof CardSchema>;
export type PaymentRequest = z.infer<typeof PaymentRequestSchema>;
export type CreateRecipientRequest = z.infer<typeof CreateRecipientRequestSchema>;
export type Address = z.infer<typeof AddressSchema>;
export type ElectronicRoutingInfo = z.infer<typeof ElectronicRoutingInfoSchema>;