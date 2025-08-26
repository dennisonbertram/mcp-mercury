/**
 * Tests for Transaction Resources
 * Purpose: Ensure transaction resources properly expose Mercury transaction history via MCP
 */

import { TransactionResourceHandler } from '../../../src/server/resources/transactions.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { PermissionsManager, PermissionLevel, Operation } from '../../../src/server/auth/permissions.js';
import { CacheManager } from '../../../src/server/utils/cache.js';
import { InsufficientPermissionsError } from '../../../src/server/utils/errors.js';

// Mock dependencies
jest.mock('../../../src/server/mercury-client.js');
jest.mock('../../../src/server/auth/permissions.js');

describe('TransactionResourceHandler', () => {
  let handler: TransactionResourceHandler;
  let mockClient: jest.Mocked<MercuryApiClient>;
  let mockPermissions: jest.Mocked<PermissionsManager>;
  let cache: CacheManager<any>;

  const mockTransactions = [
    {
      id: 'txn-001',
      accountId: 'acc-123',
      amount: { amount: '-150.00', currency: 'USD' },
      status: 'completed',
      description: 'Payment to Acme Corp',
      createdAt: '2024-03-01T10:00:00Z',
      type: 'ach',
      recipientId: 'recipient-001',
      direction: 'outgoing'
    },
    {
      id: 'txn-002',
      accountId: 'acc-123',
      amount: { amount: '1000.00', currency: 'USD' },
      status: 'completed',
      description: 'Customer payment',
      createdAt: '2024-03-02T14:30:00Z',
      type: 'wire',
      direction: 'incoming'
    },
    {
      id: 'txn-003',
      accountId: 'acc-456',
      amount: { amount: '-75.50', currency: 'USD' },
      status: 'pending',
      description: 'Vendor payment',
      createdAt: '2024-03-03T09:15:00Z',
      type: 'check',
      recipientId: 'recipient-002',
      direction: 'outgoing'
    }
  ];

  beforeEach(() => {
    // Create mocks
    mockClient = new MercuryApiClient({ apiToken: 'test' }) as jest.Mocked<MercuryApiClient>;
    mockPermissions = new PermissionsManager(PermissionLevel.READ_WRITE) as jest.Mocked<PermissionsManager>;
    cache = new CacheManager();
    
    // Note: Mercury API doesn't have a direct transaction endpoint yet,
    // but we'll mock it for future implementation
    (mockClient as any).getTransactions = jest.fn().mockResolvedValue(mockTransactions);
    (mockClient as any).getTransaction = jest.fn().mockImplementation((id) => {
      const txn = mockTransactions.find(t => t.id === id);
      return txn ? Promise.resolve(txn) : Promise.reject(new Error(`Transaction ${id} not found`));
    });
    
    mockPermissions.requirePermission = jest.fn();
    mockPermissions.canPerform = jest.fn().mockReturnValue(true);

    // Create handler instance
    handler = new TransactionResourceHandler(mockClient, mockPermissions, cache);
  });

  describe('readResource - account transactions', () => {
    it('should return transactions for specific account', async () => {
      const accountTransactions = mockTransactions.filter(t => t.accountId === 'acc-123');
      (mockClient as any).getTransactions.mockResolvedValueOnce(accountTransactions);
      
      const result = await handler.readResource('mercury://account/acc-123/transactions');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://account/acc-123/transactions',
          text: JSON.stringify(accountTransactions, null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_TRANSACTIONS);
      expect((mockClient as any).getTransactions).toHaveBeenCalledWith('acc-123');
    });

    it('should throw InsufficientPermissionsError if no permission', async () => {
      mockPermissions.requirePermission.mockImplementation(() => {
        throw new InsufficientPermissionsError(Operation.READ_TRANSACTIONS);
      });

      await expect(handler.readResource('mercury://account/acc-123/transactions'))
        .rejects.toThrow(InsufficientPermissionsError);
    });

    it('should return empty array for account with no transactions', async () => {
      (mockClient as any).getTransactions.mockResolvedValueOnce([]);
      
      const result = await handler.readResource('mercury://account/acc-456/transactions');
      
      expect(result.contents[0].text).toBe('[]');
    });

    it('should cache transactions with short TTL', async () => {
      const accountTransactions = mockTransactions.filter(t => t.accountId === 'acc-123');
      (mockClient as any).getTransactions.mockResolvedValue(accountTransactions);
      
      // First call - should fetch from API
      await handler.readResource('mercury://account/acc-123/transactions');
      expect((mockClient as any).getTransactions).toHaveBeenCalledTimes(1);
      
      // Second call - should use cache
      await handler.readResource('mercury://account/acc-123/transactions');
      expect((mockClient as any).getTransactions).toHaveBeenCalledTimes(1); // Still only 1 call
    });

    it('should validate account ID is provided', async () => {
      await expect(handler.readResource('mercury://account//transactions'))
        .rejects.toThrow('Account ID is required');
    });
  });

  describe('readResource - specific transaction', () => {
    it('should return specific transaction details', async () => {
      const result = await handler.readResource('mercury://transaction/txn-001');

      expect(result).toEqual({
        contents: [{
          uri: 'mercury://transaction/txn-001',
          text: JSON.stringify(mockTransactions[0], null, 2),
          mimeType: 'application/json'
        }]
      });
      
      expect(mockPermissions.requirePermission).toHaveBeenCalledWith(Operation.READ_TRANSACTIONS);
      expect((mockClient as any).getTransaction).toHaveBeenCalledWith('txn-001');
    });

    it('should throw error for non-existent transaction', async () => {
      await expect(handler.readResource('mercury://transaction/invalid'))
        .rejects.toThrow('Transaction invalid not found');
    });

    it('should cache individual transaction data', async () => {
      // First call
      await handler.readResource('mercury://transaction/txn-001');
      expect((mockClient as any).getTransaction).toHaveBeenCalledTimes(1);
      
      // Second call should use cache
      await handler.readResource('mercury://transaction/txn-001');
      expect((mockClient as any).getTransaction).toHaveBeenCalledTimes(1);
    });

    it('should validate transaction ID is provided', async () => {
      await expect(handler.readResource('mercury://transaction/'))
        .rejects.toThrow('Transaction ID is required');
    });
  });

  describe('readResource - invalid URIs', () => {
    it('should throw error for unknown resource URI', async () => {
      await expect(handler.readResource('mercury://unknown'))
        .rejects.toThrow('Unknown resource: mercury://unknown');
    });

    it('should throw error for malformed transaction URI patterns', async () => {
      await expect(handler.readResource('mercury://transactions'))
        .rejects.toThrow('Unknown resource: mercury://transactions');
    });
  });

  describe('listResources', () => {
    it('should list all available resource templates', async () => {
      const result = await handler.listResources();

      expect(result).toEqual({
        resources: [],
        resourceTemplates: [
          {
            uriTemplate: 'mercury://account/{accountId}/transactions',
            name: 'Account Transactions',
            description: 'Get transaction history for specific account',
            mimeType: 'application/json'
          },
          {
            uriTemplate: 'mercury://transaction/{transactionId}',
            name: 'Transaction Details',
            description: 'Get specific transaction details',
            mimeType: 'application/json'
          }
        ]
      });
    });

    it('should filter templates based on permissions', async () => {
      mockPermissions.canPerform.mockReturnValue(false);
      
      const result = await handler.listResources();
      
      expect(result.resourceTemplates).toEqual([]);
      expect(mockPermissions.canPerform).toHaveBeenCalledWith(Operation.READ_TRANSACTIONS);
    });
  });
});