/**
 * Authentication System Integration Tests
 * Purpose: Test the integration of TokenManager and PermissionsManager with the MCP server
 * 
 * These tests verify:
 * - Token manager works with real Mercury client initialization
 * - Permissions properly filter tools and resources
 * - Authentication flow integrates with MCP server
 * - Error handling propagates correctly through the system
 */

import { TokenManager } from '../../src/server/auth/token-manager.js';
import { PermissionsManager, PermissionLevel, Operation } from '../../src/server/auth/permissions.js';
import { MercuryApiClient } from '../../src/server/mercury-client.js';
import { AuthenticationError } from '../../src/server/utils/errors.js';
import { jest } from '@jest/globals';

// Mock the Mercury client to avoid real API calls
jest.mock('../../src/server/mercury-client.js');

describe('Authentication System Integration', () => {
  let tokenManager: TokenManager;
  let permissionsManager: PermissionsManager;
  let mockMercuryClient: jest.Mocked<MercuryApiClient>;
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment
    process.env = { ...originalEnv };
    jest.clearAllMocks();
    
    // Setup mock Mercury client
    mockMercuryClient = {
      validateToken: jest.fn(),
      getAccounts: jest.fn(),
      createRecipient: jest.fn(),
      sendPayment: jest.fn(),
      getRecipients: jest.fn(),
    } as any;
    
    (MercuryApiClient as jest.MockedClass<typeof MercuryApiClient>).mockImplementation(() => mockMercuryClient);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Full Authentication Flow', () => {
    it('should initialize with read-write token and expose all capabilities', async () => {
      // Setup
      process.env.MERCURY_API_TOKEN = 'rw_token_123';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      mockMercuryClient.createRecipient.mockResolvedValue({ id: 'test' });
      
      // Initialize token manager
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Create permissions manager with detected permissions
      permissionsManager = new PermissionsManager(
        tokenManager.getPermissionLevel() as PermissionLevel
      );
      
      // Verify READ_WRITE permissions detected
      expect(tokenManager.getPermissionLevel()).toBe('READ_WRITE');
      
      // Define sample MCP tools
      const tools = [
        { name: 'mercury_getAccounts', description: 'Get accounts' },
        { name: 'mercury_sendPayment', description: 'Send payment' },
        { name: 'mercury_createRecipient', description: 'Create recipient' },
      ];
      
      // All tools should be available
      const filteredTools = permissionsManager.filterTools(tools);
      expect(filteredTools).toHaveLength(3);
      expect(filteredTools.map(t => t.name)).toContain('mercury_sendPayment');
    });

    it('should initialize with read-only token and limit capabilities', async () => {
      // Setup
      process.env.MERCURY_API_TOKEN = 'ro_token_123';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      // Mock 403 error for write operations
      const error403 = new Error('Forbidden');
      (error403 as any).response = { status: 403 };
      mockMercuryClient.createRecipient.mockRejectedValue(error403);
      
      // Initialize token manager
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Create permissions manager
      permissionsManager = new PermissionsManager(
        tokenManager.getPermissionLevel() as PermissionLevel
      );
      
      // Verify READ_ONLY permissions detected
      expect(tokenManager.getPermissionLevel()).toBe('READ_ONLY');
      
      // Define sample MCP tools
      const tools = [
        { name: 'mercury_getAccounts', description: 'Get accounts' },
        { name: 'mercury_sendPayment', description: 'Send payment' },
        { name: 'mercury_createRecipient', description: 'Create recipient' },
      ];
      
      // Only read tools should be available
      const filteredTools = permissionsManager.filterTools(tools);
      expect(filteredTools).toHaveLength(1);
      expect(filteredTools.map(t => t.name)).not.toContain('mercury_sendPayment');
      expect(filteredTools.map(t => t.name)).not.toContain('mercury_createRecipient');
    });
  });

  describe('Permission Enforcement in Operations', () => {
    it('should allow read operations with read-only token', async () => {
      // Setup with read-only token
      process.env.MERCURY_API_TOKEN = 'ro_token';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([
        { 
          id: 'acc1', 
          name: 'Test Account', 
          availableBalance: 1000,
          currentBalance: 1000,
          accountNumber: '1234567890',
          routingNumber: '021000021',
          status: 'active',
          type: 'mercury',
          kind: 'checking',
          createdAt: new Date().toISOString(),
          canReceiveTransactions: true,
          nickname: null,
          legalBusinessName: 'Test Business'
        }
      ]);
      
      const error403 = new Error('Forbidden');
      (error403 as any).response = { status: 403 };
      mockMercuryClient.createRecipient.mockRejectedValue(error403);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      permissionsManager = new PermissionsManager(
        tokenManager.getPermissionLevel() as PermissionLevel
      );
      
      // Should allow read operations
      expect(() => {
        permissionsManager.requirePermission(Operation.READ_ACCOUNTS);
      }).not.toThrow();
      
      // Simulate reading accounts
      const client = tokenManager.getMercuryClient();
      const accounts = await client.getAccounts();
      expect(accounts).toHaveLength(1);
    });

    it('should block write operations with read-only token', async () => {
      // Setup with read-only token
      process.env.MERCURY_API_TOKEN = 'ro_token';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      const error403 = new Error('Forbidden');
      (error403 as any).response = { status: 403 };
      mockMercuryClient.createRecipient.mockRejectedValue(error403);
      mockMercuryClient.sendPayment.mockRejectedValue(error403);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      permissionsManager = new PermissionsManager(
        tokenManager.getPermissionLevel() as PermissionLevel
      );
      
      // Should block write operations
      expect(() => {
        permissionsManager.requirePermission(Operation.SEND_PAYMENT);
      }).toThrow('Insufficient permissions for operation: SEND_PAYMENT');
      
      // Attempting to send payment should fail at permission check
      const shouldSendPayment = permissionsManager.canPerform(Operation.SEND_PAYMENT);
      expect(shouldSendPayment).toBe(false);
    });
  });

  describe('Resource Filtering', () => {
    it('should filter resources based on token permissions', async () => {
      // Setup with read-only token
      process.env.MERCURY_API_TOKEN = 'ro_token';
      process.env.MERCURY_TOKEN_MODE = 'READ_ONLY'; // Force read-only mode
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      permissionsManager = new PermissionsManager(
        tokenManager.getPermissionLevel() as PermissionLevel
      );
      
      // Define MCP resources
      const resources = [
        { uri: 'mercury://accounts', name: 'Accounts', mimeType: 'application/json' },
        { uri: 'mercury://recipients', name: 'Recipients', mimeType: 'application/json' },
        { uri: 'mercury://payments/create', name: 'Create Payment', mimeType: 'application/json' },
        { uri: 'mercury://recipients/create', name: 'Create Recipient', mimeType: 'application/json' },
      ];
      
      const filtered = permissionsManager.filterResources(resources);
      
      // Should only include read resources
      expect(filtered).toHaveLength(2);
      expect(filtered.map(r => r.uri)).toContain('mercury://accounts');
      expect(filtered.map(r => r.uri)).toContain('mercury://recipients');
      expect(filtered.map(r => r.uri)).not.toContain('mercury://payments/create');
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid token gracefully', async () => {
      process.env.MERCURY_API_TOKEN = 'invalid_token';
      mockMercuryClient.validateToken.mockResolvedValue(false);
      
      tokenManager = new TokenManager();
      
      await expect(tokenManager.initialize()).rejects.toThrow(AuthenticationError);
      await expect(tokenManager.initialize()).rejects.toThrow('Invalid Mercury API token');
    });

    it('should handle network errors during initialization', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      mockMercuryClient.validateToken.mockRejectedValue(new Error('Network timeout'));
      
      tokenManager = new TokenManager();
      
      await expect(tokenManager.initialize()).rejects.toThrow('Failed to validate Mercury API token: Network timeout');
    });

    it('should default to read-only on permission detection failure', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      mockMercuryClient.createRecipient.mockRejectedValue(new Error('Unknown error'));
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Should default to READ_ONLY for safety
      expect(tokenManager.getPermissionLevel()).toBe('READ_ONLY');
    });
  });

  describe('Environment Configuration', () => {
    it('should respect MERCURY_TOKEN_MODE environment variable', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      process.env.MERCURY_TOKEN_MODE = 'READ_ONLY';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Should not attempt to detect permissions
      expect(mockMercuryClient.createRecipient).not.toHaveBeenCalled();
      expect(tokenManager.getPermissionLevel()).toBe('READ_ONLY');
    });

    it('should use custom API base URL if provided', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      process.env.MERCURY_API_BASE_URL = 'https://custom.mercury.com/api';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      mockMercuryClient.createRecipient.mockResolvedValue({ id: 'test' });
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(MercuryApiClient).toHaveBeenCalledWith(
        expect.objectContaining({
          baseUrl: 'https://custom.mercury.com/api',
        })
      );
    });
  });

  describe('Permission Descriptions', () => {
    it('should provide meaningful permission descriptions', async () => {
      // Test READ_ONLY description
      let pm = new PermissionsManager(PermissionLevel.READ_ONLY);
      expect(pm.getPermissionDescription()).toContain('Read-only access');
      expect(pm.getPermissionDescription()).toContain('view accounts');
      
      // Test READ_WRITE description  
      pm = new PermissionsManager(PermissionLevel.READ_WRITE);
      expect(pm.getPermissionDescription()).toContain('Read-write access');
      expect(pm.getPermissionDescription()).toContain('send payments');
    });

    it('should list allowed operations correctly', async () => {
      // READ_ONLY should only list read operations
      let pm = new PermissionsManager(PermissionLevel.READ_ONLY);
      const readOnlyOps = pm.getAllowedOperations();
      expect(readOnlyOps).toContain(Operation.READ_ACCOUNTS);
      expect(readOnlyOps).not.toContain(Operation.SEND_PAYMENT);
      
      // READ_WRITE should list all operations
      pm = new PermissionsManager(PermissionLevel.READ_WRITE);
      const readWriteOps = pm.getAllowedOperations();
      expect(readWriteOps).toContain(Operation.READ_ACCOUNTS);
      expect(readWriteOps).toContain(Operation.SEND_PAYMENT);
    });
  });
});