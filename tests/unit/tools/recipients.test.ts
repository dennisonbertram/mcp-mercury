/**
 * Unit tests for recipient management tools
 * Purpose: Test mercury_createRecipient and mercury_validateRecipient tool implementations
 */

import { jest } from '@jest/globals';
import {
  createRecipientHandler,
  validateRecipientHandler,
  registerRecipientTools,
} from '../../../src/server/tools/recipients.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { PermissionsManager, Operation } from '../../../src/server/auth/permissions.js';
import { InsufficientPermissionsError } from '../../../src/server/utils/errors.js';

// Mock dependencies
jest.mock('../../../src/server/mercury-client.js');

describe('Recipient Management Tools', () => {
  let mockMercuryClient: jest.Mocked<MercuryApiClient>;
  let mockPermissions: jest.Mocked<PermissionsManager>;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mock Mercury client
    mockMercuryClient = {
      createRecipient: jest.fn(),
      getRecipients: jest.fn(),
    } as any;
    
    // Setup mock permissions
    mockPermissions = {
      requirePermission: jest.fn(),
      canPerform: jest.fn().mockReturnValue(true),
    } as any;
  });

  describe('mercury_createRecipient', () => {
    describe('createRecipientHandler', () => {
      it('should create ACH recipient with valid input', async () => {
        const input = {
          name: 'John Doe',
          emails: ['john@example.com', 'j.doe@company.org'],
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

        const expectedResponse = {
          id: '789e0123-e89b-12d3-a456-426614174000',
          name: 'John Doe',
          status: 'active',
          emails: input.emails,
          defaultPaymentMethod: 'ach',
        };

        mockMercuryClient.createRecipient.mockResolvedValue(expectedResponse);

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);
        
        expect(result.content).toEqual([
          {
            type: 'text',
            text: expect.stringContaining('Recipient created successfully'),
          }
        ]);
        expect(result.content[0].text).toContain(expectedResponse.id);
        expect(result.isError).toBeUndefined();
        
        // Verify permission check was called
        expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.CREATE_RECIPIENT);
        
        // Verify Mercury client was called with correct params
        expect(mockMercuryClient.createRecipient).toHaveBeenCalledWith(input);
      });

      it('should create electronic recipient without routing info', async () => {
        const input = {
          name: 'Jane Smith',
          emails: ['jane@example.com'],
          paymentMethod: 'electronic',
          electronicRoutingInfo: {
            routingNumber: '021000021',
            accountNumber: '9876543210',
            electronicAccountType: 'savings',
            bankName: 'Bank of America',
            address: {
              address1: '456 Oak Ave',
              city: 'Los Angeles',
              region: 'CA',
              postalCode: '90001',
              country: 'US',
            },
          },
        };

        const expectedResponse = {
          id: 'abc45678-e89b-12d3-a456-426614174000',
          name: 'Jane Smith',
          status: 'active',
        };

        mockMercuryClient.createRecipient.mockResolvedValue(expectedResponse);

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);
        
        expect(result.content[0].text).toContain('Recipient created successfully');
        expect(mockMercuryClient.createRecipient).toHaveBeenCalled();
      });

      it('should return error for insufficient permissions', async () => {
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

        mockPermissions.requirePermission.mockImplementation(() => {
          throw new InsufficientPermissionsError(Operation.CREATE_RECIPIENT);
        });

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Insufficient permissions');
        expect(mockMercuryClient.createRecipient).not.toHaveBeenCalled();
      });

      it('should return error for missing routing info for ACH', async () => {
        const input = {
          name: 'John Doe',
          emails: ['john@example.com'],
          paymentMethod: 'ach',
          // Missing electronicRoutingInfo
        };

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('routing info');
        expect(mockMercuryClient.createRecipient).not.toHaveBeenCalled();
      });

      it('should return error for invalid routing number', async () => {
        const input = {
          name: 'John Doe',
          emails: ['john@example.com'],
          paymentMethod: 'ach',
          electronicRoutingInfo: {
            routingNumber: '123456789', // Invalid checksum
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

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('checksum');
        expect(mockMercuryClient.createRecipient).not.toHaveBeenCalled();
      });

      it('should return error for invalid email addresses', async () => {
        const input = {
          name: 'John Doe',
          emails: ['not-an-email', 'john@example.com'],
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

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('email');
        expect(mockMercuryClient.createRecipient).not.toHaveBeenCalled();
      });

      it('should handle Mercury API errors gracefully', async () => {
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

        mockMercuryClient.createRecipient.mockRejectedValue(
          new Error('Mercury API error: Duplicate recipient')
        );

        const result = await createRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('Mercury API error');
      });
    });

    describe('validateRecipientHandler', () => {
      it('should validate valid ACH recipient input', async () => {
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

        const result = await validateRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.content).toEqual([
          {
            type: 'text',
            text: expect.stringContaining('Recipient parameters are valid'),
          }
        ]);
        expect(result.content[0].text).toContain('ACH');
        expect(result.isError).toBeUndefined();
      });

      it('should detect invalid address format', async () => {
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
              region: 'NYC', // Should be 2 chars
              postalCode: '10001',
              country: 'US',
            },
          },
        };

        const result = await validateRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('region');
      });

      it('should check for duplicate recipients when checkDuplicate is true', async () => {
        const input = {
          name: 'John Doe',
          emails: ['john@example.com'],
          paymentMethod: 'ach',
          checkDuplicate: true,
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

        mockMercuryClient.getRecipients.mockResolvedValue([
          {
            name: 'John Doe',
            emails: ['john@example.com'],
            electronicRoutingInfo: {
              accountNumber: '1234567890',
            },
          },
        ]);

        const result = await validateRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.isError).toBe(true);
        expect(result.content[0].text).toContain('already exists');
        expect(mockMercuryClient.getRecipients).toHaveBeenCalled();
      });

      it('should validate when no duplicates found', async () => {
        const input = {
          name: 'Jane Smith',
          emails: ['jane@example.com'],
          paymentMethod: 'ach',
          checkDuplicate: true,
          electronicRoutingInfo: {
            routingNumber: '021000021',
            accountNumber: '9999999999',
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

        mockMercuryClient.getRecipients.mockResolvedValue([
          {
            name: 'John Doe',
            emails: ['john@example.com'],
            electronicRoutingInfo: {
              accountNumber: '1234567890',
            },
          },
        ]);

        const result = await validateRecipientHandler(input, mockMercuryClient, mockPermissions);

        expect(result.content[0].text).toContain('No duplicate recipients found');
        expect(result.isError).toBeUndefined();
      });
    });
  });

  describe('Tool Registration', () => {
    it('should register recipient tools with correct metadata', () => {
      const mockServer = {
        registerTool: jest.fn(),
      } as any;

      registerRecipientTools(mockServer, mockMercuryClient, mockPermissions);

      // Check mercury_createRecipient registration
      expect(mockServer.registerTool).toHaveBeenCalledWith(
        'mercury_createRecipient',
        expect.objectContaining({
          title: 'Create Recipient',
          description: expect.stringContaining('Create'),
          inputSchema: expect.any(Object),
        }),
        expect.any(Function)
      );

      // Check mercury_validateRecipient registration
      expect(mockServer.registerTool).toHaveBeenCalledWith(
        'mercury_validateRecipient',
        expect.objectContaining({
          title: 'Validate Recipient',
          description: expect.stringContaining('Validate'),
          inputSchema: expect.any(Object),
        }),
        expect.any(Function)
      );
    });
  });
});