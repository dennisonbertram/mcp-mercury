/**
 * Tests for Account Resources
 * Purpose: Ensure account resources properly expose Mercury banking data via MCP
 */

import { AccountResourceHandler } from '../../../src/server/resources/accounts.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { PermissionsManager, PermissionLevel, Operation } from '../../../src/server/auth/permissions.js';
import { CacheManager } from '../../../src/server/utils/cache.js';
import { InsufficientPermissionsError } from '../../../src/server/utils/errors.js';

// Mock dependencies
jest.mock('../../../src/server/mercury-client.js');
jest.mock('../../../src/server/auth/permissions.js');

describe('AccountResourceHandler', () => {
  let handler: AccountResourceHandler;
  let mockClient: jest.Mocked<MercuryApiClient>;
  let mockPermissions: jest.Mocked<PermissionsManager>;
  let cache: CacheManager<any>;

  const mockAccounts = [
    {
      id: 'acc-123',
      name: 'Main Account',
      type: 'checking',
      availableBalance: { amount: '10000.00', currency: 'USD' },
      currentBalance: { amount: '10500.00', currency: 'USD' },
      accountNumber: '****1234',
      routingNumber: '123456789',
      status: 'active'
    },
    {
      id: 'acc-456',
      name: 'Savings Account',
      type: 'savings',
      availableBalance: { amount: '50000.00', currency: 'USD' },
      currentBalance: { amount: '50000.00', currency: 'USD' },
      accountNumber: '****5678',
      routingNumber: '123456789',
      status: 'active'
    }
  ];

  const mockCards = [
    {
      id: 'card-001',
      accountId: 'acc-123',
      last4: '1234',
      status: 'active',
      type: 'debit',
      cardholderName: 'John Doe',
      expirationMonth: 12,
      expirationYear: 2025
    },
    {
      id: 'card-002',
      accountId: 'acc-123',
      last4: '5678',
      status: 'active',
      type: 'virtual',
      cardholderName: 'Jane Smith',
      expirationMonth: 6,
      expirationYear: 2026
    }
  ];

  beforeEach(() => {
    // Create mocks
    mockClient = new MercuryApiClient({ apiToken: 'test' }) as jest.Mocked<MercuryApiClient>;
    mockPermissions = new PermissionsManager(PermissionLevel.READ_WRITE) as jest.Mocked<PermissionsManager>;
    cache = new CacheManager();
    
    // Setup default mock behaviors
    mockClient.getAccounts = jest.fn().mockResolvedValue(mockAccounts);
    mockClient.getAccount = jest.fn().mockImplementation((id) => {
      const account = mockAccounts.find(a => a.id === id);
      if (!account) {
        throw new Error(`Account ${id} not found`);
      }
      return Promise.resolve(account);
    });
    mockClient.getAccountCards = jest.fn().mockResolvedValue(mockCards);

    mockPermissions.requirePermission = jest.fn();
    mockPermissions.canPerform = jest.fn().mockReturnValue(true);

    // Create handler instance
    handler = new AccountResourceHandler(mockClient, mockPermissions, cache);
  });

  describe('readResource - accounts list', () => {
    it('should return all accounts with proper MCP format', async () => {
      const result = await handler.readResource('mercury://accounts');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://accounts',
          text: JSON.stringify(mockAccounts, null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_ACCOUNTS);
      expect(mockClient.getAccounts).toHaveBeenCalledTimes(1);
    });

    it('should throw InsufficientPermissionsError if no permission', async () => {
      mockPermissions.requirePermission.mockImplementation(() => {
        throw new InsufficientPermissionsError(Operation.READ_ACCOUNTS);
      });

      await expect(handler.readResource('mercury://accounts')).rejects.toThrow(InsufficientPermissionsError);
    });

    it('should use cached data if available', async () => {
      // First call - should fetch from API
      await handler.readResource('mercury://accounts');
      expect(mockClient.getAccounts).toHaveBeenCalledTimes(1);
      
      // Second call - should use cache
      await handler.readResource('mercury://accounts');
      expect(mockClient.getAccounts).toHaveBeenCalledTimes(1); // Still only 1 call
    });

    it('should handle API errors gracefully', async () => {
      mockClient.getAccounts.mockRejectedValueOnce(new Error('API Error'));
      
      await expect(handler.readResource('mercury://accounts')).rejects.toThrow('API Error');
    });
  });

  describe('readResource - specific account', () => {
    it('should return specific account details', async () => {
      const result = await handler.readResource('mercury://account/acc-123');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://account/acc-123',
          text: JSON.stringify(mockAccounts[0], null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_ACCOUNTS);
      expect(mockClient.getAccount).toHaveBeenCalledWith('acc-123');
    });

    it('should throw error for non-existent account', async () => {
      await expect(handler.readResource('mercury://account/invalid'))
        .rejects.toThrow('Account invalid not found');
    });

    it('should throw error for invalid resource URI', async () => {
      await expect(handler.readResource('mercury://unknown'))
        .rejects.toThrow('Unknown resource: mercury://unknown');
    });

    it('should cache account data with 5-minute TTL', async () => {
      // First call
      await handler.readResource('mercury://account/acc-123');
      expect(mockClient.getAccount).toHaveBeenCalledTimes(1);
      
      // Second call within TTL
      await handler.readResource('mercury://account/acc-123');
      expect(mockClient.getAccount).toHaveBeenCalledTimes(1); // Still only 1 call
    });
  });

  describe('readResource - account cards', () => {
    it('should return cards for specific account', async () => {
      const result = await handler.readResource('mercury://account/acc-123/cards');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://account/acc-123/cards',
          text: JSON.stringify(mockCards, null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_CARDS);
      expect(mockClient.getAccountCards).toHaveBeenCalledWith('acc-123');
    });

    it('should return empty array for account with no cards', async () => {
      mockClient.getAccountCards.mockResolvedValueOnce([]);
      
      const result = await handler.readResource('mercury://account/acc-456/cards');
      
      expect(result.contents[0].text).toBe('[]');
    });

    it('should cache cards with 1-minute TTL', async () => {
      // First call
      await handler.readResource('mercury://account/acc-123/cards');
      expect(mockClient.getAccountCards).toHaveBeenCalledTimes(1);
      
      // Second call within TTL
      await handler.readResource('mercury://account/acc-123/cards');
      expect(mockClient.getAccountCards).toHaveBeenCalledTimes(1); // Still only 1 call
    });

    it('should handle permission denial', async () => {
      mockPermissions.requirePermission.mockImplementation(() => {
        throw new InsufficientPermissionsError(Operation.READ_CARDS);
      });

      await expect(handler.readResource('mercury://account/acc-123/cards'))
        .rejects.toThrow(InsufficientPermissionsError);
    });
  });

  describe('listResources', () => {
    it('should list all available resources and templates', async () => {
      const result = await handler.listResources();

      expect(result).toEqual({
        resources: [{
          uri: 'mercury://accounts',
          name: 'Mercury Accounts',
          description: 'List all Mercury bank accounts',
          mimeType: 'application/json'
        }],
        resourceTemplates: [
          {
            uriTemplate: 'mercury://account/{accountId}',
            name: 'Mercury Account',
            description: 'Get specific account details',
            mimeType: 'application/json'
          },
          {
            uriTemplate: 'mercury://account/{accountId}/cards',
            name: 'Account Cards',
            description: 'Get cards for specific account',
            mimeType: 'application/json'
          }
        ]
      });
    });

    it('should filter resources based on permissions', async () => {
      mockPermissions.canPerform.mockReturnValue(false);
      
      const result = await handler.listResources();
      
      expect(result.resources).toEqual([]);
      expect(mockPermissions.canPerform).toHaveBeenCalledWith(Operation.READ_ACCOUNTS);
    });
  });
});