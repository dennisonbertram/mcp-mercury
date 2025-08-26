/**
 * Unit tests for payment tools
 * Purpose: Test mercury_sendPayment and mercury_validatePayment tool implementations
 */

import { jest } from '@jest/globals';
import {
  sendPaymentHandler,
  validatePaymentHandler,
  registerPaymentTools,
} from '../../../src/server/tools/payments.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { PermissionsManager, Operation } from '../../../src/server/auth/permissions.js';
import { InsufficientPermissionsError } from '../../../src/server/utils/errors.js';

// Mock dependencies
jest.mock('../../../src/server/mercury-client.js');

describe('Payment Tools', () => {
  let mockMercuryClient: jest.Mocked<MercuryApiClient>;
  let mockPermissions: jest.Mocked<PermissionsManager>;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mock Mercury client
    mockMercuryClient = {
      sendPayment: jest.fn(),
      getAccount: jest.fn(),
    } as any;
    
    // Setup mock permissions
    mockPermissions = {
      requirePermission: jest.fn(),
      canPerform: jest.fn().mockReturnValue(true),
    } as any;
  });

  describe('mercury_sendPayment', () => {
    describe('sendPaymentHandler', () => {
      it('should send payment with valid input', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 500.50,
          paymentMethod: 'ach',
          description: 'Invoice payment',
        };

        const expectedResponse = {
          id: '789e0123-e89b-12d3-a456-426614174000',
          status: 'pending',
          amount: 500.50,
        };

        mockMercuryClient.sendPayment.mockResolvedValue(expectedResponse);

        const result = await sendPaymentHandler(input, mockMercuryClient, mockPermissions);
        
        expect(result.content).toEqual([
          {
            type: 'text',
            text: expect.stringContaining('Payment sent successfully'),
          }
        ]);
        expect(result.isError).toBeUndefined();
        
        // Verify permission check was called
        expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.SEND_PAYMENT);
        
        // Verify Mercury client was called with correct params
        expect(mockMercuryClient.sendPayment).toHaveBeenCalledWith({
          accountId: input.accountId,
          recipientId: input.recipientId,
          amount: input.amount,
          paymentMethod: input.paymentMethod,
          description: input.description,
          idempotencyKey: expect.any(String),
        });
      });

      it('should auto-generate idempotency key if not provided', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100,
          paymentMethod: 'ach',
        };

        mockMercuryClient.sendPayment.mockResolvedValue({ id: 'test', status: 'pending' });

        await sendPaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(mockMercuryClient.sendPayment).toHaveBeenCalledWith(
          expect.objectContaining({
            idempotencyKey: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
          })
        );
      });

      it('should use provided idempotency key', async () => {
        const idempotencyKey = 'abc12345-e89b-12d3-a456-426614174000';
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100,
          paymentMethod: 'ach',
          idempotencyKey,
        };

        mockMercuryClient.sendPayment.mockResolvedValue({ id: 'test', status: 'pending' });

        await sendPaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(mockMercuryClient.sendPayment).toHaveBeenCalledWith(
          expect.objectContaining({ idempotencyKey })
        );
      });

      it('should return error for insufficient permissions', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100,
          paymentMethod: 'ach',
        };

        mockPermissions.requirePermission.mockImplementation(() => {
          throw new InsufficientPermissionsError(Operation.SEND_PAYMENT);
        });

        const result = await sendPaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Insufficient permissions');
        expect(mockMercuryClient.sendPayment).not.toHaveBeenCalled();
      });

      it('should return error for invalid amount', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: -50, // Invalid negative amount
          paymentMethod: 'ach',
        };

        const result = await sendPaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toMatch(/positive|greater than 0/i);
        expect(mockMercuryClient.sendPayment).not.toHaveBeenCalled();
      });

      it('should return error for invalid account ID', async () => {
        const input = {
          accountId: 'not-a-uuid',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100,
          paymentMethod: 'ach',
        };

        const result = await sendPaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Account ID');
        expect(mockMercuryClient.sendPayment).not.toHaveBeenCalled();
      });

      it('should handle Mercury API errors gracefully', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100,
          paymentMethod: 'ach',
        };

        mockMercuryClient.sendPayment.mockRejectedValue(new Error('Mercury API error: Insufficient funds'));

        const result = await sendPaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Mercury API error');
      });
    });

    describe('validatePaymentHandler', () => {
      it('should validate valid payment parameters', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 500.50,
          paymentMethod: 'ach',
        };

        const result = await validatePaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.content).toEqual([
          {
            type: 'text',
            text: expect.stringContaining('Payment parameters are valid'),
          }
        ]);
        expect(result.isError).toBeUndefined();
      });

      it('should detect invalid payment amount', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 10000000, // Exceeds limit
          paymentMethod: 'ach',
        };

        const result = await validatePaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('exceeds maximum');
      });

      it('should validate account exists when checkAccount is true', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100,
          paymentMethod: 'ach',
          checkAccount: true,
        };

        mockMercuryClient.getAccount.mockResolvedValue({
          id: input.accountId,
          availableBalance: 1000,
          status: 'active',
        } as any);

        const result = await validatePaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.content[0].text).toContain('Account verified');
        expect(mockMercuryClient.getAccount).toHaveBeenCalledWith(input.accountId);
      });

      it('should detect insufficient balance', async () => {
        const input = {
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 1000,
          paymentMethod: 'ach',
          checkAccount: true,
        };

        mockMercuryClient.getAccount.mockResolvedValue({
          id: input.accountId,
          availableBalance: 500, // Less than payment amount
          status: 'active',
        } as any);

        const result = await validatePaymentHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Insufficient balance');
      });
    });
  });

  describe('Tool Registration', () => {
    it('should register payment tools with correct metadata', () => {
      const mockServer = {
        registerTool: jest.fn(),
      } as any;

      registerPaymentTools(mockServer, mockMercuryClient, mockPermissions);

      // Check mercury_sendPayment registration
      expect(mockServer.registerTool).toHaveBeenCalledWith(
        'mercury_sendPayment',
        expect.objectContaining({
          title: 'Send Payment',
          description: expect.stringContaining('Send'),
          inputSchema: expect.any(Object),
        }),
        expect.any(Function)
      );

      // Check mercury_validatePayment registration
      expect(mockServer.registerTool).toHaveBeenCalledWith(
        'mercury_validatePayment',
        expect.objectContaining({
          title: 'Validate Payment',
          description: expect.stringContaining('Validate'),
          inputSchema: expect.any(Object),
        }),
        expect.any(Function)
      );
    });
  });
});