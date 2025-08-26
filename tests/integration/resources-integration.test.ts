/**
 * Integration tests for MCP Resources
 * Purpose: Ensure all resource components work together properly
 */

import { createMercuryMcpServer, initializeMercuryServer } from '../../src/server/mcp-server.js';
import { PermissionLevel } from '../../src/server/auth/permissions.js';
import { MercuryApiClient } from '../../src/server/mercury-client.js';

// Mock the Mercury client
jest.mock('../../src/server/mercury-client.js');

describe('MCP Resources Integration', () => {
  let server: any;
  let mockClient: jest.Mocked<MercuryApiClient>;

  const mockAccounts = [
    {
      id: 'acc-123',
      name: 'Main Account',
      type: 'checking',
      availableBalance: { amount: '10000.00', currency: 'USD' },
      currentBalance: { amount: '10500.00', currency: 'USD' },
      status: 'active'
    }
  ];

  const mockRecipients = [
    {
      id: 'recipient-001',
      name: 'Acme Corp',
      emails: ['payments@acme.com'],
      status: 'active',
      paymentMethod: 'ach'
    }
  ];

  const mockCards = [
    {
      id: 'card-001',
      accountId: 'acc-123',
      last4: '1234',
      status: 'active',
      type: 'debit'
    }
  ];

  beforeEach(() => {
    // Setup mock Mercury client
    mockClient = new MercuryApiClient({ apiToken: 'test' }) as jest.Mocked<MercuryApiClient>;
    mockClient.validateToken = jest.fn().mockResolvedValue(true);
    mockClient.getAccounts = jest.fn().mockResolvedValue(mockAccounts);
    mockClient.getAccount = jest.fn().mockResolvedValue(mockAccounts[0]);
    mockClient.getAccountCards = jest.fn().mockResolvedValue(mockCards);
    mockClient.getRecipients = jest.fn().mockResolvedValue(mockRecipients);
    
    // Override the constructor to return our mock
    (MercuryApiClient as any).mockImplementation(() => mockClient);

    // Create server with test configuration
    server = createMercuryMcpServer({
      apiToken: 'test-token',
      permissionLevel: PermissionLevel.READ_WRITE
    });
  });

  describe('Server Initialization', () => {
    it('should initialize server with resources', async () => {
      await initializeMercuryServer(server);
      
      expect(mockClient.validateToken).toHaveBeenCalled();
      expect((server as any)._mercuryComponents).toBeDefined();
      expect((server as any)._mercuryComponents.resourceManager).toBeDefined();
    });

    it('should throw error if no API token provided', () => {
      expect(() => createMercuryMcpServer({ apiToken: '' }))
        .toThrow('Mercury API token is required');
    });

    it('should throw error if token validation fails', async () => {
      mockClient.validateToken.mockResolvedValueOnce(false);
      
      await expect(initializeMercuryServer(server))
        .rejects.toThrow('Invalid Mercury API token');
    });
  });

  describe('Resource Listing', () => {
    beforeEach(async () => {
      await initializeMercuryServer(server);
    });

    it('should list all available resources and templates', async () => {
      // Get the resource manager from the server components
      const resourceManager = (server as any)._mercuryComponents.resourceManager;
      const accountHandler = resourceManager.getHandlers().accounts;
      const recipientHandler = resourceManager.getHandlers().recipients;
      const transactionHandler = resourceManager.getHandlers().transactions;
      
      // Combine results from all handlers
      const [accounts, recipients, transactions] = await Promise.all([
        accountHandler.listResources(),
        recipientHandler.listResources(),
        transactionHandler.listResources()
      ]);
      
      const result = {
        resources: [
          ...accounts.resources,
          ...recipients.resources,
          ...transactions.resources
        ],
        resourceTemplates: [
          ...accounts.resourceTemplates || [],
          ...recipients.resourceTemplates || [],
          ...transactions.resourceTemplates || []
        ]
      };

      expect(result.resources).toContainEqual({
        uri: 'mercury://accounts',
        name: 'Mercury Accounts',
        description: 'List all Mercury bank accounts',
        mimeType: 'application/json'
      });

      expect(result.resources).toContainEqual({
        uri: 'mercury://recipients',
        name: 'Payment Recipients',
        description: 'List all payment recipients',
        mimeType: 'application/json'
      });

      expect(result.resourceTemplates).toContainEqual({
        uriTemplate: 'mercury://account/{accountId}',
        name: 'Mercury Account',
        description: 'Get specific account details',
        mimeType: 'application/json'
      });

      expect(result.resourceTemplates).toContainEqual({
        uriTemplate: 'mercury://account/{accountId}/cards',
        name: 'Account Cards',
        description: 'Get cards for specific account',
        mimeType: 'application/json'
      });

      expect(result.resourceTemplates).toContainEqual({
        uriTemplate: 'mercury://account/{accountId}/transactions',
        name: 'Account Transactions',
        description: 'Get transaction history for specific account',
        mimeType: 'application/json'
      });
    });

    it('should filter resources based on permissions', async () => {
      // Create server with read-only permissions
      const readOnlyServer = createMercuryMcpServer({
        apiToken: 'test-token',
        permissionLevel: PermissionLevel.READ_ONLY
      });
      await initializeMercuryServer(readOnlyServer);
      
      const resourceManager = (readOnlyServer as any)._mercuryComponents.resourceManager;
      const accountHandler = resourceManager.getHandlers().accounts;
      
      const result = await accountHandler.listResources();

      // Should still have read resources
      expect(result.resources.length).toBeGreaterThan(0);
      expect(result.resourceTemplates.length).toBeGreaterThan(0);
    });
  });

  describe('Resource Reading', () => {
    let resourceManager: any;

    beforeEach(async () => {
      await initializeMercuryServer(server);
      resourceManager = (server as any)._mercuryComponents.resourceManager;
    });

    it('should read accounts list', async () => {
      const accountHandler = resourceManager.getHandlers().accounts;
      const result = await accountHandler.readResource('mercury://accounts');

      expect(result.contents).toHaveLength(1);
      expect(result.contents[0].uri).toBe('mercury://accounts');
      expect(result.contents[0].mimeType).toBe('application/json');
      expect(JSON.parse(result.contents[0].text)).toEqual(mockAccounts);
    });

    it('should read specific account', async () => {
      const accountHandler = resourceManager.getHandlers().accounts;
      const result = await accountHandler.readResource('mercury://account/acc-123');

      expect(result.contents[0].uri).toBe('mercury://account/acc-123');
      expect(JSON.parse(result.contents[0].text)).toEqual(mockAccounts[0]);
    });

    it('should read account cards', async () => {
      const accountHandler = resourceManager.getHandlers().accounts;
      const result = await accountHandler.readResource('mercury://account/acc-123/cards');

      expect(result.contents[0].uri).toBe('mercury://account/acc-123/cards');
      expect(JSON.parse(result.contents[0].text)).toEqual(mockCards);
    });

    it('should read recipients list', async () => {
      const recipientHandler = resourceManager.getHandlers().recipients;
      const result = await recipientHandler.readResource('mercury://recipients');

      expect(result.contents[0].uri).toBe('mercury://recipients');
      expect(JSON.parse(result.contents[0].text)).toEqual(mockRecipients);
    });

    it('should handle unknown resource URIs', async () => {
      const accountHandler = resourceManager.getHandlers().accounts;
      await expect(accountHandler.readResource('mercury://unknown'))
        .rejects.toThrow('Unknown resource: mercury://unknown');
    });

    it('should use caching for repeated requests', async () => {
      const accountHandler = resourceManager.getHandlers().accounts;
      
      // First request
      await accountHandler.readResource('mercury://accounts');
      expect(mockClient.getAccounts).toHaveBeenCalledTimes(1);

      // Second request should use cache
      await accountHandler.readResource('mercury://accounts');
      expect(mockClient.getAccounts).toHaveBeenCalledTimes(1); // Still only 1 call
    });
  });

  describe('Permission Enforcement', () => {
    it('should allow read access with read-only permissions', async () => {
      // Create server that simulates read-only token
      const readOnlyServer = createMercuryMcpServer({
        apiToken: 'test-token',
        permissionLevel: PermissionLevel.READ_ONLY
      });
      await initializeMercuryServer(readOnlyServer);

      const resourceManager = (readOnlyServer as any)._mercuryComponents.resourceManager;
      const accountHandler = resourceManager.getHandlers().accounts;

      // Reading should work
      const result = await accountHandler.readResource('mercury://accounts');
      expect(result.contents).toHaveLength(1);
      // Write operations would be denied (tested in tool tests)
    });
  });
});