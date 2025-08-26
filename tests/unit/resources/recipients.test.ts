/**
 * Tests for Recipient Resources
 * Purpose: Ensure recipient resources properly expose Mercury payment recipient data via MCP
 */

import { RecipientResourceHandler } from '../../../src/server/resources/recipients.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { PermissionsManager, PermissionLevel, Operation } from '../../../src/server/auth/permissions.js';
import { CacheManager } from '../../../src/server/utils/cache.js';
import { InsufficientPermissionsError } from '../../../src/server/utils/errors.js';

// Mock dependencies
jest.mock('../../../src/server/mercury-client.js');
jest.mock('../../../src/server/auth/permissions.js');

describe('RecipientResourceHandler', () => {
  let handler: RecipientResourceHandler;
  let mockClient: jest.Mocked<MercuryApiClient>;
  let mockPermissions: jest.Mocked<PermissionsManager>;
  let cache: CacheManager<any>;

  const mockRecipients = [
    {
      id: 'recipient-001',
      name: 'Acme Corp',
      emails: ['payments@acme.com'],
      status: 'active',
      paymentMethod: 'ach',
      electronicRoutingInfo: {
        routingNumber: '123456789',
        accountNumber: '****5678',
        accountType: 'businessChecking',
        bankName: 'Chase Bank'
      },
      createdAt: '2024-01-15T10:00:00Z'
    },
    {
      id: 'recipient-002',
      name: 'Vendor Inc',
      emails: ['billing@vendor.com', 'accounts@vendor.com'],
      status: 'active',
      paymentMethod: 'wire',
      wireRoutingInfo: {
        routingNumber: '987654321',
        accountNumber: '****1234',
        bankName: 'Bank of America'
      },
      createdAt: '2024-02-01T14:30:00Z'
    }
  ];

  beforeEach(() => {
    // Create mocks
    mockClient = new MercuryApiClient({ apiToken: 'test' }) as jest.Mocked<MercuryApiClient>;
    mockPermissions = new PermissionsManager(PermissionLevel.READ_WRITE) as jest.Mocked<PermissionsManager>;
    cache = new CacheManager();
    
    // Setup default mock behaviors
    mockClient.getRecipients = jest.fn().mockResolvedValue(mockRecipients);
    
    mockPermissions.requirePermission = jest.fn();
    mockPermissions.canPerform = jest.fn().mockReturnValue(true);

    // Create handler instance
    handler = new RecipientResourceHandler(mockClient, mockPermissions, cache);
  });

  describe('readResource - recipients list', () => {
    it('should return all recipients with proper MCP format', async () => {
      const result = await handler.readResource('mercury://recipients');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://recipients',
          text: JSON.stringify(mockRecipients, null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_RECIPIENTS);
      expect(mockClient.getRecipients).toHaveBeenCalledTimes(1);
    });

    it('should throw InsufficientPermissionsError if no permission', async () => {
      mockPermissions.requirePermission.mockImplementation(() => {
        throw new InsufficientPermissionsError(Operation.READ_RECIPIENTS);
      });

      await expect(handler.readResource('mercury://recipients')).rejects.toThrow(InsufficientPermissionsError);
    });

    it('should use cached data with 10-minute TTL', async () => {
      // First call - should fetch from API
      await handler.readResource('mercury://recipients');
      expect(mockClient.getRecipients).toHaveBeenCalledTimes(1);
      
      // Second call - should use cache
      await handler.readResource('mercury://recipients');
      expect(mockClient.getRecipients).toHaveBeenCalledTimes(1); // Still only 1 call
    });

    it('should handle empty recipient list', async () => {
      mockClient.getRecipients.mockResolvedValueOnce([]);
      
      const result = await handler.readResource('mercury://recipients');
      
      expect(result.contents[0].text).toBe('[]');
    });

    it('should handle API errors gracefully', async () => {
      mockClient.getRecipients.mockRejectedValueOnce(new Error('API Error'));
      
      await expect(handler.readResource('mercury://recipients')).rejects.toThrow('API Error');
    });
  });

  describe('readResource - specific recipient', () => {
    it('should return specific recipient details', async () => {
      // Mock finding specific recipient
      mockClient.getRecipients.mockResolvedValueOnce(mockRecipients);
      
      const result = await handler.readResource('mercury://recipient/recipient-001');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://recipient/recipient-001',
          text: JSON.stringify(mockRecipients[0], null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_RECIPIENTS);
    });

    it('should throw error for non-existent recipient', async () => {
      mockClient.getRecipients.mockResolvedValueOnce(mockRecipients);
      
      await expect(handler.readResource('mercury://recipient/invalid'))
        .rejects.toThrow('Recipient invalid not found');
    });

    it('should cache individual recipient data', async () => {
      mockClient.getRecipients.mockResolvedValue(mockRecipients);
      
      // First call
      await handler.readResource('mercury://recipient/recipient-001');
      expect(mockClient.getRecipients).toHaveBeenCalledTimes(1);
      
      // Second call should use cache
      await handler.readResource('mercury://recipient/recipient-001');
      expect(mockClient.getRecipients).toHaveBeenCalledTimes(1);
    });
  });

  describe('readResource - invalid URIs', () => {
    it('should throw error for unknown resource URI', async () => {
      await expect(handler.readResource('mercury://unknown'))
        .rejects.toThrow('Unknown resource: mercury://unknown');
    });

    it('should throw error for malformed recipient URI', async () => {
      await expect(handler.readResource('mercury://recipient/'))
        .rejects.toThrow('Recipient ID is required');
    });
  });

  describe('listResources', () => {
    it('should list all available resources and templates', async () => {
      const result = await handler.listResources();

      expect(result).toEqual({
        resources: [{
          uri: 'mercury://recipients',
          name: 'Payment Recipients',
          description: 'List all payment recipients',
          mimeType: 'application/json'
        }],
        resourceTemplates: [{
          uriTemplate: 'mercury://recipient/{recipientId}',
          name: 'Recipient Details',
          description: 'Get specific recipient details',
          mimeType: 'application/json'
        }]
      });
    });

    it('should filter resources based on permissions', async () => {
      mockPermissions.canPerform.mockReturnValue(false);
      
      const result = await handler.listResources();
      
      expect(result.resources).toEqual([]);
      expect(mockPermissions.canPerform).toHaveBeenCalledWith(Operation.READ_RECIPIENTS);
    });
  });
});