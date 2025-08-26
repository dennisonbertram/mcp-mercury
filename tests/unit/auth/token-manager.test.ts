/**
 * TokenManager Test Suite
 * Purpose: Tests for secure token storage, validation, and permissions detection
 * 
 * We're testing:
 * 1. Token loading from environment variables
 * 2. Token format validation
 * 3. Token authentication with Mercury API
 * 4. Permission level detection (READ_ONLY vs READ_WRITE)
 * 5. Error handling for invalid or missing tokens
 */

import { TokenManager } from '../../../src/server/auth/token-manager.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { AuthenticationError, ValidationError } from '../../../src/server/utils/errors.js';
import { jest } from '@jest/globals';

// Mock the MercuryApiClient
jest.mock('../../../src/server/mercury-client.js');

describe('TokenManager', () => {
  let tokenManager: TokenManager;
  let mockMercuryClient: jest.Mocked<MercuryApiClient>;
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment variables
    process.env = { ...originalEnv };
    
    // Clear all mocks
    jest.clearAllMocks();
    
    // Setup mock Mercury client
    mockMercuryClient = {
      validateToken: jest.fn(),
      getAccounts: jest.fn(),
      createRecipient: jest.fn(),
    } as any;
    
    (MercuryApiClient as jest.MockedClass<typeof MercuryApiClient>).mockImplementation(() => mockMercuryClient);
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Token Loading', () => {
    it('should load token from environment variable', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token_123';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(tokenManager.getToken()).toBe('test_token_123');
    });

    it('should throw error if token is not provided', async () => {
      delete process.env.MERCURY_API_TOKEN;
      
      tokenManager = new TokenManager();
      
      await expect(tokenManager.initialize()).rejects.toThrow(ValidationError);
      await expect(tokenManager.initialize()).rejects.toThrow('MERCURY_API_TOKEN environment variable is required');
    });

    it('should trim whitespace from token', async () => {
      process.env.MERCURY_API_TOKEN = '  test_token_123  ';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(tokenManager.getToken()).toBe('test_token_123');
    });

    it('should reject empty token after trimming', async () => {
      process.env.MERCURY_API_TOKEN = '   ';
      
      tokenManager = new TokenManager();
      
      await expect(tokenManager.initialize()).rejects.toThrow(ValidationError);
      await expect(tokenManager.initialize()).rejects.toThrow('MERCURY_API_TOKEN cannot be empty');
    });
  });

  describe('Token Validation', () => {
    beforeEach(() => {
      process.env.MERCURY_API_TOKEN = 'valid_token_123';
    });

    it('should validate token with Mercury API', async () => {
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(mockMercuryClient.validateToken).toHaveBeenCalled();
      expect(tokenManager.isValidated()).toBe(true);
    });

    it('should throw AuthenticationError for invalid token', async () => {
      mockMercuryClient.validateToken.mockResolvedValue(false);
      
      tokenManager = new TokenManager();
      
      await expect(tokenManager.initialize()).rejects.toThrow(AuthenticationError);
      await expect(tokenManager.initialize()).rejects.toThrow('Invalid Mercury API token');
    });

    it('should handle network errors during validation', async () => {
      mockMercuryClient.validateToken.mockRejectedValue(new Error('Network error'));
      
      tokenManager = new TokenManager();
      
      await expect(tokenManager.initialize()).rejects.toThrow('Failed to validate Mercury API token: Network error');
    });
  });

  describe('Permission Detection', () => {
    beforeEach(() => {
      process.env.MERCURY_API_TOKEN = 'test_token';
    });

    it('should detect READ_WRITE permissions when recipient creation succeeds', async () => {
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      // Mock successful recipient creation (indicates write permissions)
      mockMercuryClient.createRecipient.mockResolvedValue({
        id: 'test_recipient_id',
        name: 'Test Recipient',
      });
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(tokenManager.getPermissionLevel()).toBe('READ_WRITE');
    });

    it('should detect READ_ONLY permissions when recipient creation fails with 403', async () => {
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      // Mock 403 error for recipient creation (indicates read-only token)
      const error403 = new Error('Forbidden');
      (error403 as any).response = { status: 403 };
      mockMercuryClient.createRecipient.mockRejectedValue(error403);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(tokenManager.getPermissionLevel()).toBe('READ_ONLY');
    });

    it('should handle unexpected errors during permission detection', async () => {
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      // Mock unexpected error
      mockMercuryClient.createRecipient.mockRejectedValue(new Error('Unexpected error'));
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Should default to READ_ONLY on unexpected errors
      expect(tokenManager.getPermissionLevel()).toBe('READ_ONLY');
    });

    it('should skip permission detection if explicitly set to READ_ONLY mode', async () => {
      process.env.MERCURY_TOKEN_MODE = 'READ_ONLY';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Should not call createRecipient for permission detection
      expect(mockMercuryClient.createRecipient).not.toHaveBeenCalled();
      expect(tokenManager.getPermissionLevel()).toBe('READ_ONLY');
    });
  });

  describe('Mercury Client Creation', () => {
    it('should create Mercury client with correct configuration', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token_123';
      process.env.MERCURY_API_BASE_URL = 'https://test.mercury.com';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(MercuryApiClient).toHaveBeenCalledWith({
        apiToken: 'test_token_123',
        baseUrl: 'https://test.mercury.com',
      });
    });

    it('should use default base URL if not provided', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token_123';
      delete process.env.MERCURY_API_BASE_URL;
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      expect(MercuryApiClient).toHaveBeenCalledWith({
        apiToken: 'test_token_123',
        baseUrl: undefined, // Will use default in MercuryApiClient
      });
    });

    it('should provide Mercury client instance', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token_123';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      const client = tokenManager.getMercuryClient();
      expect(client).toBe(mockMercuryClient);
    });
  });

  describe('Security', () => {
    it('should never expose token in error messages', async () => {
      process.env.MERCURY_API_TOKEN = 'super_secret_token_xyz';
      mockMercuryClient.validateToken.mockRejectedValue(new Error('Connection failed'));
      
      tokenManager = new TokenManager();
      
      try {
        await tokenManager.initialize();
      } catch (error: any) {
        expect(error.message).not.toContain('super_secret_token_xyz');
      }
    });

    it('should mask token when logging is enabled', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token_123';
      process.env.ENABLE_DEBUG_LOGGING = 'true';
      mockMercuryClient.validateToken.mockResolvedValue(true);
      mockMercuryClient.getAccounts.mockResolvedValue([]);
      
      const consoleSpy = jest.spyOn(console, 'log');
      
      tokenManager = new TokenManager();
      await tokenManager.initialize();
      
      // Check that if any logging occurred, it didn't include the actual token
      const allLogs = consoleSpy.mock.calls.flat().join(' ');
      expect(allLogs).not.toContain('test_token_123');
      
      consoleSpy.mockRestore();
    });
  });
});