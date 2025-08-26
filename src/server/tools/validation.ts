/**
 * Validation helpers for MCP tool inputs
 * Purpose: Comprehensive validation utilities for all tool parameters
 * Ensures data integrity and business rule compliance before Mercury API calls
 */

import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { PaymentMethodSchema } from '../utils/schemas.js';

/**
 * Result of validation operations
 */
export interface ValidationResult<T = any> {
  isValid: boolean;
  value?: T;
  error?: string;
}

/**
 * Maximum allowed payment amount (Mercury's limit)
 * Set to $1 million for safety - adjust based on Mercury's actual limits
 */
const MAX_PAYMENT_AMOUNT = 1000000;

/**
 * Validate a payment amount
 * Ensures amount is positive, within limits, and has proper decimal precision
 */
export function validateAmount(amount: number): ValidationResult<number> {
  // Check if positive
  if (amount <= 0) {
    return {
      isValid: false,
      error: 'Amount must be positive',
    };
  }

  // Check maximum limit
  if (amount > MAX_PAYMENT_AMOUNT) {
    return {
      isValid: false,
      error: `Amount exceeds maximum limit of $${MAX_PAYMENT_AMOUNT.toLocaleString()}`,
    };
  }

  // Check decimal places (max 2 for USD)
  const decimalPlaces = (amount.toString().split('.')[1] || '').length;
  if (decimalPlaces > 2) {
    return {
      isValid: false,
      error: 'Amount must have at most 2 decimal places',
    };
  }

  return {
    isValid: true,
    value: amount,
  };
}

/**
 * Validate a US routing number
 * Uses ABA checksum algorithm for validation
 */
export function validateRoutingNumber(routingNumber: string): ValidationResult<string> {
  // Check format - must be 9 digits
  if (!/^\d{9}$/.test(routingNumber)) {
    return {
      isValid: false,
      error: 'Routing number must be exactly 9 numeric digits',
    };
  }

  // Validate checksum using ABA algorithm
  const digits = routingNumber.split('').map(Number);
  const checksum = (
    3 * (digits[0] + digits[3] + digits[6]) +
    7 * (digits[1] + digits[4] + digits[7]) +
    1 * (digits[2] + digits[5] + digits[8])
  ) % 10;

  if (checksum !== 0) {
    return {
      isValid: false,
      error: 'Invalid routing number checksum',
    };
  }

  return {
    isValid: true,
    value: routingNumber,
  };
}

/**
 * Validate email address
 */
export function validateEmail(email: string): ValidationResult<string> {
  const emailSchema = z.string().email();
  
  try {
    emailSchema.parse(email);
    return {
      isValid: true,
      value: email,
    };
  } catch (error) {
    return {
      isValid: false,
      error: 'Invalid email address format',
    };
  }
}

/**
 * Payment input schema
 */
const PaymentInputSchema = z.object({
  accountId: z.string().uuid(),
  recipientId: z.string().uuid(),
  amount: z.number().positive(),
  paymentMethod: PaymentMethodSchema,
  idempotencyKey: z.string().uuid().optional(),
  description: z.string().optional(),
});

export type PaymentInput = z.infer<typeof PaymentInputSchema>;

/**
 * Validate payment input for mercury_sendPayment tool
 */
export function validatePaymentInput(input: any): ValidationResult<PaymentInput & { idempotencyKey: string }> {
  // First validate basic schema
  try {
    PaymentInputSchema.parse(input);
  } catch (error: any) {
    const zodError = error as z.ZodError;
    const firstError = zodError.errors[0];
    const fieldName = firstError.path.join('.');
    
    // Provide user-friendly error messages
    if (fieldName === 'accountId') {
      return {
        isValid: false,
        error: 'Account ID must be a valid UUID',
      };
    } else if (fieldName === 'recipientId') {
      return {
        isValid: false,
        error: 'Recipient ID must be a valid UUID',
      };
    } else if (fieldName === 'paymentMethod') {
      return {
        isValid: false,
        error: 'Invalid payment method. Must be one of: ach, electronic, wire, check',
      };
    }
    
    return {
      isValid: false,
      error: firstError.message,
    };
  }

  // Validate amount with business rules
  const amountValidation = validateAmount(input.amount);
  if (!amountValidation.isValid) {
    return {
      isValid: false,
      error: amountValidation.error,
    };
  }

  // Auto-generate idempotency key if not provided
  const idempotencyKey = input.idempotencyKey || uuidv4();

  return {
    isValid: true,
    value: {
      ...input,
      idempotencyKey,
    },
  };
}

/**
 * Recipient input schema  
 */
const RecipientInputSchema = z.object({
  name: z.string().min(1),
  emails: z.array(z.string().email()).min(1),
  paymentMethod: PaymentMethodSchema,
  electronicRoutingInfo: z.object({
    routingNumber: z.string(),
    accountNumber: z.string().min(1),
    electronicAccountType: z.enum(['businessChecking', 'personalChecking', 'savings']),
    bankName: z.string().min(1),
    address: z.object({
      address1: z.string().min(1),
      city: z.string().min(1),
      region: z.string().length(2),
      postalCode: z.string().regex(/^\d{5}(-\d{4})?$/),
      country: z.string().length(2).default('US'),
    }),
  }).optional(),
});

export type RecipientInput = z.infer<typeof RecipientInputSchema>;

/**
 * Validate recipient input for mercury_createRecipient tool
 */
export function validateRecipientInput(input: any): ValidationResult<RecipientInput> {
  // Check if name is empty
  if (!input.name || input.name.trim() === '') {
    return {
      isValid: false,
      error: 'Recipient name is required',
    };
  }

  // For ACH/electronic payments, routing info is required
  if ((input.paymentMethod === 'ach' || input.paymentMethod === 'electronic') && !input.electronicRoutingInfo) {
    return {
      isValid: false,
      error: 'Electronic routing info is required for ACH/electronic payments',
    };
  }

  // Validate emails
  if (input.emails && Array.isArray(input.emails)) {
    for (const email of input.emails) {
      const emailValidation = validateEmail(email);
      if (!emailValidation.isValid) {
        return {
          isValid: false,
          error: `Invalid email address: ${email}`,
        };
      }
    }
  }

  // Validate routing number if provided
  if (input.electronicRoutingInfo?.routingNumber) {
    const routingValidation = validateRoutingNumber(input.electronicRoutingInfo.routingNumber);
    if (!routingValidation.isValid) {
      return {
        isValid: false,
        error: routingValidation.error,
      };
    }
  }

  // Validate schema
  try {
    const parsed = RecipientInputSchema.parse(input);
    return {
      isValid: true,
      value: parsed,
    };
  } catch (error: any) {
    const zodError = error as z.ZodError;
    const firstError = zodError.errors[0];
    const fieldName = firstError.path.join('.');
    
    // Provide user-friendly error messages for address fields
    if (fieldName.includes('region')) {
      return {
        isValid: false,
        error: 'State/region must be exactly 2 characters (e.g., NY)',
      };
    } else if (fieldName.includes('postalCode')) {
      return {
        isValid: false,
        error: 'Invalid US postal code format',
      };
    }
    
    return {
      isValid: false,
      error: firstError.message,
    };
  }
}

/**
 * Validate UUID format
 */
export function validateUuid(value: string, fieldName: string): ValidationResult<string> {
  const uuidSchema = z.string().uuid();
  
  try {
    uuidSchema.parse(value);
    return {
      isValid: true,
      value,
    };
  } catch (error) {
    return {
      isValid: false,
      error: `${fieldName} must be a valid UUID`,
    };
  }
}

/**
 * Sanitize user input to prevent injection attacks
 */
export function sanitizeInput(input: string): string {
  // Remove any potential script tags or SQL injection attempts
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/['";]/g, '')
    .trim();
}