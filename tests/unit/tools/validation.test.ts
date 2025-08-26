/**
 * Unit tests for tool validation helpers
 * Purpose: Verify input validation utilities for all MCP tool parameters
 */

import {
  validatePaymentInput,
  validateRecipientInput,
  validateRoutingNumber,
  validateAmount,
  validateEmail,
} from '../../../src/server/tools/validation.js';

describe('Tool Validation Helpers', () => {
  describe('validateAmount', () => {
    it('should accept positive amounts', () => {
      const result = validateAmount(100.50);
      expect(result.isValid).toBe(true);
      expect(result.value).toBe(100.50);
    });

    it('should reject negative amounts', () => {
      const result = validateAmount(-50);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('positive');
    });

    it('should reject zero amount', () => {
      const result = validateAmount(0);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('positive');
    });

    it('should enforce maximum amount limit', () => {
      const result = validateAmount(10000000); // $10 million
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('exceeds maximum');
    });

    it('should enforce decimal precision', () => {
      const result = validateAmount(100.999);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('decimal places');
    });
  });

  describe('validateRoutingNumber', () => {
    it('should accept valid 9-digit routing number', () => {
      const result = validateRoutingNumber('021000021'); // Valid Chase routing number
      expect(result.isValid).toBe(true);
      expect(result.value).toBe('021000021');
    });

    it('should reject routing numbers with wrong length', () => {
      const result = validateRoutingNumber('12345678');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('9 numeric digits');
    });

    it('should reject non-numeric routing numbers', () => {
      const result = validateRoutingNumber('12345678a');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('numeric');
    });

    it('should validate routing number checksum', () => {
      const result = validateRoutingNumber('123456789'); // Invalid checksum
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('checksum');
    });
  });

  describe('validateEmail', () => {
    it('should accept valid email addresses', () => {
      const result = validateEmail('test@example.com');
      expect(result.isValid).toBe(true);
      expect(result.value).toBe('test@example.com');
    });

    it('should reject invalid email formats', () => {
      const result = validateEmail('not-an-email');
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('email');
    });

    it('should handle emails with special characters', () => {
      const result = validateEmail('user+tag@example.co.uk');
      expect(result.isValid).toBe(true);
      expect(result.value).toBe('user+tag@example.co.uk');
    });
  });

  describe('validatePaymentInput', () => {
    it('should validate complete payment input', () => {
      const input = {
        accountId: '123e4567-e89b-12d3-a456-426614174000',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 500.00,
        paymentMethod: 'ach',
        description: 'Invoice payment',
      };

      const result = validatePaymentInput(input);
      expect(result.isValid).toBe(true);
      expect(result.value).toEqual(expect.objectContaining({
        ...input,
        idempotencyKey: expect.any(String), // Auto-generated
      }));
    });

    it('should auto-generate idempotency key if not provided', () => {
      const input = {
        accountId: '123e4567-e89b-12d3-a456-426614174000',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 500.00,
        paymentMethod: 'ach',
      };

      const result = validatePaymentInput(input);
      expect(result.isValid).toBe(true);
      expect(result.value?.idempotencyKey).toBeDefined();
      expect(result.value?.idempotencyKey).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });

    it('should use provided idempotency key', () => {
      const idempotencyKey = '789e0123-e89b-12d3-a456-426614174000';
      const input = {
        accountId: '123e4567-e89b-12d3-a456-426614174000',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 500.00,
        paymentMethod: 'ach',
        idempotencyKey,
      };

      const result = validatePaymentInput(input);
      expect(result.isValid).toBe(true);
      expect(result.value?.idempotencyKey).toBe(idempotencyKey);
    });

    it('should reject invalid account ID format', () => {
      const input = {
        accountId: 'not-a-uuid',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 500.00,
        paymentMethod: 'ach',
      };

      const result = validatePaymentInput(input);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Account ID');
    });

    it('should reject invalid payment method', () => {
      const input = {
        accountId: '123e4567-e89b-12d3-a456-426614174000',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 500.00,
        paymentMethod: 'invalid' as any,
      };

      const result = validatePaymentInput(input);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('payment method');
    });
  });

  describe('validateRecipientInput', () => {
    it('should validate complete ACH recipient input', () => {
      const input = {
        name: 'John Doe',
        emails: ['john@example.com'],
        paymentMethod: 'ach',
        electronicRoutingInfo: {
          routingNumber: '021000021',
          accountNumber: '1234567890',
          electronicAccountType: 'businessChecking',
          bankName: 'Chase Bank',
          address: {
            address1: '123 Main St',
            city: 'New York',
            region: 'NY',
            postalCode: '10001',
            country: 'US',
          },
        },
      };

      const result = validateRecipientInput(input);
      expect(result.isValid).toBe(true);
      expect(result.value).toEqual(input);
    });

    it('should require electronicRoutingInfo for ACH recipients', () => {
      const input = {
        name: 'John Doe',
        emails: ['john@example.com'],
        paymentMethod: 'ach',
      };

      const result = validateRecipientInput(input);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('routing info');
    });

    it('should validate multiple email addresses', () => {
      const input = {
        name: 'John Doe',
        emails: ['john@example.com', 'j.doe@company.org'],
        paymentMethod: 'electronic',
        electronicRoutingInfo: {
          routingNumber: '021000021',
          accountNumber: '1234567890',
          electronicAccountType: 'businessChecking',
          bankName: 'Chase Bank',
          address: {
            address1: '123 Main St',
            city: 'New York',
            region: 'NY',
            postalCode: '10001',
            country: 'US',
          },
        },
      };

      const result = validateRecipientInput(input);
      expect(result.isValid).toBe(true);
      expect(result.value?.emails).toHaveLength(2);
    });

    it('should reject empty recipient name', () => {
      const input = {
        name: '',
        emails: ['john@example.com'],
        paymentMethod: 'ach',
        electronicRoutingInfo: {
          routingNumber: '021000021',
          accountNumber: '1234567890',
          electronicAccountType: 'businessChecking',
          bankName: 'Chase Bank',
          address: {
            address1: '123 Main St',
            city: 'New York',
            region: 'NY',
            postalCode: '10001',
            country: 'US',
          },
        },
      };

      const result = validateRecipientInput(input);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('name');
    });

    it('should validate address format', () => {
      const input = {
        name: 'John Doe',
        emails: ['john@example.com'],
        paymentMethod: 'ach',
        electronicRoutingInfo: {
          routingNumber: '021000021',
          accountNumber: '1234567890',
          electronicAccountType: 'businessChecking',
          bankName: 'Chase Bank',
          address: {
            address1: '123 Main St',
            city: 'New York',
            region: 'INVALID', // Should be 2 chars
            postalCode: '10001',
            country: 'US',
          },
        },
      };

      const result = validateRecipientInput(input);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('region');
    });
  });
});