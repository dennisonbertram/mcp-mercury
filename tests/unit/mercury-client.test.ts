/**
 * Unit tests for Mercury API Client
 * Purpose: Comprehensive testing of Mercury API client methods with proper mocking
 * Tests all API endpoints and error handling scenarios
 */

import { MercuryApiClient } from '../../src/server/mercury-client';
import {
  AuthenticationError,
  RateLimitError,
  ResourceNotFoundError,
  ValidationError,
  MercuryApiError,
} from '../../src/server/utils/errors';
import axios from 'axios';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock uuid for predictable idempotency keys
jest.mock('uuid', () => ({
  v4: jest.fn(() => 'test-uuid-123'),
}));

describe('Mercury API Client', () => {
  let client: MercuryApiClient;
  const mockApiToken = 'test-api-token-123';

  beforeEach(() => {
    // Reset mocks before each test
    jest.clearAllMocks();
    
    // Mock axios.create to return a mock instance
    mockedAxios.create.mockReturnValue({
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() },
      },
    } as any);
  });

  describe('Client Creation', () => {
    test('should create client with required config', () => {
      client = new MercuryApiClient({ apiToken: mockApiToken });
      
      expect(client).toBeDefined();
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: 'https://backend.mercury.com/api/v1',
          timeout: 30000,
          headers: expect.objectContaining({
            'Authorization': `Bearer ${mockApiToken}`,
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          }),
        })
      );
    });

    test('should create client with custom base URL', () => {
      const customUrl = 'https://api.mercury.com/api/v1';
      client = new MercuryApiClient({ 
        apiToken: mockApiToken,
        baseUrl: customUrl 
      });
      
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          baseURL: customUrl,
        })
      );
    });

    test('should create client with custom timeout', () => {
      const customTimeout = 60000;
      client = new MercuryApiClient({ 
        apiToken: mockApiToken,
        timeout: customTimeout 
      });
      
      expect(mockedAxios.create).toHaveBeenCalledWith(
        expect.objectContaining({
          timeout: customTimeout,
        })
      );
    });
  });

  describe('Token Validation', () => {
    test('should validate token successfully', async () => {
      const mockAxiosInstance = {
        get: jest.fn().mockResolvedValue({ data: { accounts: [] } }),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      
      mockedAxios.create.mockReturnValue(mockAxiosInstance as any);
      
      client = new MercuryApiClient({ apiToken: mockApiToken });
      const isValid = await client.validateToken();
      
      expect(isValid).toBe(true);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/accounts');
    });

    test('should return false for invalid token', async () => {
      const mockAxiosInstance = {
        get: jest.fn().mockRejectedValue(new Error('Unauthorized')),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      
      mockedAxios.create.mockReturnValue(mockAxiosInstance as any);
      
      client = new MercuryApiClient({ apiToken: 'invalid-token' });
      const isValid = await client.validateToken();
      
      expect(isValid).toBe(false);
    });
  });

  describe('Interceptors', () => {
    test('should set up request and response interceptors', () => {
      const mockAxiosInstance = {
        get: jest.fn(),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      
      mockedAxios.create.mockReturnValue(mockAxiosInstance as any);
      
      client = new MercuryApiClient({ apiToken: mockApiToken });
      
      expect(mockAxiosInstance.interceptors.request.use).toHaveBeenCalled();
      expect(mockAxiosInstance.interceptors.response.use).toHaveBeenCalled();
    });
  });

  describe('Account API Methods', () => {
    let mockAxiosInstance: any;

    beforeEach(() => {
      mockAxiosInstance = {
        get: jest.fn(),
        post: jest.fn(),
        patch: jest.fn(),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      mockedAxios.create.mockReturnValue(mockAxiosInstance);
      client = new MercuryApiClient({ apiToken: mockApiToken });
    });

    describe('getAccounts', () => {
      test('should fetch all accounts successfully', async () => {
        const mockResponse = {
          data: {
            accounts: [
              {
                id: '550e8400-e29b-41d4-a716-446655440000',
                name: 'Test Account',
                accountNumber: '123456',
                routingNumber: '987654321',
                status: 'active',
                type: 'mercury',
                kind: 'checking',
                availableBalance: 10000,
                currentBalance: 10000,
                createdAt: '2024-01-01T00:00:00Z',
                canReceiveTransactions: true,
                nickname: 'Main Account',
                legalBusinessName: 'Test Business LLC',
              },
            ],
          },
        };
        mockAxiosInstance.get.mockResolvedValue(mockResponse);

        const result = await client.getAccounts();

        expect(mockAxiosInstance.get).toHaveBeenCalledWith('/accounts');
        expect(result).toEqual(mockResponse.data.accounts);
      });

      test('should handle authentication error', async () => {
        const error = {
          response: {
            status: 401,
            data: { message: 'Invalid API token' },
          },
        };
        mockAxiosInstance.get.mockRejectedValue(error);

        await expect(client.getAccounts()).rejects.toThrow(AuthenticationError);
      });

      test('should handle rate limit error', async () => {
        const error = {
          response: {
            status: 429,
            headers: { 'retry-after': '60' },
            data: { message: 'Rate limit exceeded' },
          },
        };
        mockAxiosInstance.get.mockRejectedValue(error);

        await expect(client.getAccounts()).rejects.toThrow(RateLimitError);
      });
    });

    describe('getAccount', () => {
      test('should fetch a specific account', async () => {
        const accountId = '550e8400-e29b-41d4-a716-446655440000';
        const mockResponse = {
          data: {
            id: accountId,
            name: 'Test Account',
            accountNumber: '123456',
            routingNumber: '987654321',
            status: 'active',
            type: 'mercury',
            kind: 'checking',
            availableBalance: 10000,
            currentBalance: 10000,
            createdAt: '2024-01-01T00:00:00Z',
            canReceiveTransactions: true,
            nickname: 'Main Account',
            legalBusinessName: 'Test Business LLC',
          },
        };
        mockAxiosInstance.get.mockResolvedValue(mockResponse);

        const result = await client.getAccount(accountId);

        expect(mockAxiosInstance.get).toHaveBeenCalledWith(`/account/${accountId}`);
        expect(result).toEqual(mockResponse.data);
      });

      test('should validate account ID format', async () => {
        await expect(client.getAccount('')).rejects.toThrow(ValidationError);
        await expect(client.getAccount('invalid-id')).rejects.toThrow(ValidationError);
      });

      test('should handle account not found', async () => {
        const accountId = '550e8400-e29b-41d4-a716-446655440000';
        const error = {
          response: {
            status: 404,
            data: { 
              message: 'Account not found',
              resourceType: 'Account',
              resourceId: accountId 
            },
          },
        };
        mockAxiosInstance.get.mockRejectedValue(error);

        await expect(client.getAccount(accountId)).rejects.toThrow(ResourceNotFoundError);
      });
    });

    describe('getAccountCards', () => {
      test('should fetch cards for an account', async () => {
        const accountId = '550e8400-e29b-41d4-a716-446655440000';
        const mockResponse = {
          data: {
            cards: [
              {
                cardId: 'card-123',
                createdAt: '2024-01-01T00:00:00Z',
                lastFourDigits: '1234',
                nameOnCard: 'John Doe',
                network: 'visa',
                status: 'active',
                physicalCardStatus: 'active',
              },
            ],
          },
        };
        mockAxiosInstance.get.mockResolvedValue(mockResponse);

        const result = await client.getAccountCards(accountId);

        expect(mockAxiosInstance.get).toHaveBeenCalledWith(`/account/${accountId}/cards`);
        expect(result).toEqual(mockResponse.data.cards);
      });
    });
  });

  describe('Recipient API Methods', () => {
    let mockAxiosInstance: any;

    beforeEach(() => {
      mockAxiosInstance = {
        get: jest.fn(),
        post: jest.fn(),
        patch: jest.fn(),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      mockedAxios.create.mockReturnValue(mockAxiosInstance);
      client = new MercuryApiClient({ apiToken: mockApiToken });
    });

    describe('getRecipients', () => {
      test('should fetch all recipients', async () => {
        const mockResponse = {
          data: {
            recipients: [
              {
                id: '550e8400-e29b-41d4-a716-446655440001',
                name: 'Test Recipient',
                status: 'active',
                emails: ['test@example.com'],
                defaultPaymentMethod: 'ach',
                dateLastPaid: null,
                checkInfo: null,
                internationalWireRoutingInfo: null,
                domesticWireRoutingInfo: null,
                electronicRoutingInfo: {
                  accountNumber: '987654321',
                  routingNumber: '123456789',
                  electronicAccountType: 'businessChecking',
                  bankName: 'Test Bank',
                  address: {
                    address1: '123 Main St',
                    city: 'New York',
                    region: 'NY',
                    postalCode: '10001',
                    country: 'US',
                  },
                },
              },
            ],
            total: 1,
          },
        };
        mockAxiosInstance.get.mockResolvedValue(mockResponse);

        const result = await client.getRecipients();

        expect(mockAxiosInstance.get).toHaveBeenCalledWith('/recipients');
        expect(result).toEqual(mockResponse.data.recipients);
      });
    });

    describe('createRecipient', () => {
      test('should create a new recipient', async () => {
        const recipientData = {
          name: 'New Recipient',
          emails: ['recipient@example.com'],
          paymentMethod: 'ach' as const,
          electronicRoutingInfo: {
            routingNumber: '123456789',
            accountNumber: '987654321',
            electronicAccountType: 'businessChecking' as const,
            bankName: 'Test Bank',
            address: {
              address1: '123 Main St',
              city: 'New York',
              region: 'NY',
              postalCode: '10001',
              country: 'US',
            },
          },
        };
        const mockResponse = {
          data: {
            id: '550e8400-e29b-41d4-a716-446655440002',
            ...recipientData,
            status: 'active',
            defaultPaymentMethod: 'ach',
            dateLastPaid: null,
            checkInfo: null,
            internationalWireRoutingInfo: null,
            domesticWireRoutingInfo: null,
          },
        };
        mockAxiosInstance.post.mockResolvedValue(mockResponse);

        const result = await client.createRecipient(recipientData);

        expect(mockAxiosInstance.post).toHaveBeenCalledWith('/recipients', recipientData);
        expect(result).toMatchObject({
          id: '550e8400-e29b-41d4-a716-446655440002',
          name: 'New Recipient',
          emails: ['recipient@example.com'],
          status: 'active',
        });
      });

      test('should validate recipient data', async () => {
        const invalidData = {
          name: '', // empty name
          emails: ['invalid-email'], // invalid email
          paymentMethod: 'invalid' as any, // invalid payment method
        };

        await expect(client.createRecipient(invalidData)).rejects.toThrow(ValidationError);
      });
    });
  });

  describe('Payment API Methods', () => {
    let mockAxiosInstance: any;

    beforeEach(() => {
      mockAxiosInstance = {
        get: jest.fn(),
        post: jest.fn(),
        patch: jest.fn(),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      mockedAxios.create.mockReturnValue(mockAxiosInstance);
      client = new MercuryApiClient({ apiToken: mockApiToken });
    });

    describe('sendPayment', () => {
      test('should send a payment successfully', async () => {
        const paymentData = {
          accountId: '550e8400-e29b-41d4-a716-446655440000',
          recipientId: '550e8400-e29b-41d4-a716-446655440001',
          amount: 100.50,
          paymentMethod: 'ach' as const,
          description: 'Test payment',
        };
        const mockResponse = {
          data: {
            id: 'trans-123',
            status: 'pending',
            amount: paymentData.amount,
            recipientId: paymentData.recipientId,
          },
        };
        mockAxiosInstance.post.mockResolvedValue(mockResponse);

        const result = await client.sendPayment(paymentData);

        expect(mockAxiosInstance.post).toHaveBeenCalledWith(
          `/account/${paymentData.accountId}/transactions`,
          expect.objectContaining({
            recipientId: paymentData.recipientId,
            amount: paymentData.amount,
            paymentMethod: paymentData.paymentMethod,
            idempotencyKey: 'test-uuid-123', // mocked UUID
            description: paymentData.description,
          })
        );
        expect(result).toEqual(mockResponse.data);
      });

      test('should use provided idempotency key', async () => {
        const paymentData = {
          accountId: '550e8400-e29b-41d4-a716-446655440000',
          recipientId: '550e8400-e29b-41d4-a716-446655440001',
          amount: 100.50,
          paymentMethod: 'ach' as const,
          idempotencyKey: 'custom-key-456',
        };
        const mockResponse = { data: { id: 'trans-123' } };
        mockAxiosInstance.post.mockResolvedValue(mockResponse);

        await client.sendPayment(paymentData);

        expect(mockAxiosInstance.post).toHaveBeenCalledWith(
          `/account/${paymentData.accountId}/transactions`,
          expect.objectContaining({
            idempotencyKey: 'custom-key-456',
          })
        );
      });

      test('should validate payment data', async () => {
        const invalidData = {
          accountId: 'invalid-id',
          recipientId: 'invalid-id',
          amount: -100, // negative amount
          paymentMethod: 'invalid' as any,
        };

        await expect(client.sendPayment(invalidData)).rejects.toThrow(ValidationError);
      });

      test('should handle insufficient funds error', async () => {
        const paymentData = {
          accountId: '550e8400-e29b-41d4-a716-446655440000',
          recipientId: '550e8400-e29b-41d4-a716-446655440001',
          amount: 999999.99,
          paymentMethod: 'ach' as const,
        };
        const error = {
          response: {
            status: 400,
            data: { 
              message: 'Insufficient funds',
              code: 'INSUFFICIENT_FUNDS'
            },
          },
        };
        mockAxiosInstance.post.mockRejectedValue(error);

        await expect(client.sendPayment(paymentData)).rejects.toThrow(MercuryApiError);
      });
    });
  });

  describe('Retry Logic', () => {
    let mockAxiosInstance: any;

    beforeEach(() => {
      mockAxiosInstance = {
        get: jest.fn(),
        post: jest.fn(),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      mockedAxios.create.mockReturnValue(mockAxiosInstance);
      client = new MercuryApiClient({ 
        apiToken: mockApiToken,
        retryAttempts: 3,
        retryDelay: 100,
      });
    });

    test('should retry on transient errors', async () => {
      // First two attempts fail, third succeeds
      mockAxiosInstance.get
        .mockRejectedValueOnce({ 
          response: { status: 503 } 
        })
        .mockRejectedValueOnce({ 
          response: { status: 502 } 
        })
        .mockResolvedValueOnce({ 
          data: { accounts: [] } 
        });

      const result = await client.getAccounts();

      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
      expect(result).toEqual([]);
    });

    test('should not retry on client errors', async () => {
      mockAxiosInstance.get.mockRejectedValue({ 
        response: { 
          status: 400,
          data: { message: 'Bad request' }
        } 
      });

      await expect(client.getAccounts()).rejects.toThrow(MercuryApiError);
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(1);
    });

    test('should respect max retry attempts', async () => {
      mockAxiosInstance.get.mockRejectedValue({ 
        response: { status: 503 } 
      });

      await expect(client.getAccounts()).rejects.toThrow(MercuryApiError);
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
    });
  });

  describe('Logging', () => {
    let mockAxiosInstance: any;
    let consoleLogSpy: jest.SpyInstance;
    let consoleErrorSpy: jest.SpyInstance;

    beforeEach(() => {
      mockAxiosInstance = {
        get: jest.fn(),
        post: jest.fn(),
        interceptors: {
          request: { use: jest.fn() },
          response: { use: jest.fn() },
        },
      };
      mockedAxios.create.mockReturnValue(mockAxiosInstance);
      consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();
      consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
    });

    afterEach(() => {
      consoleLogSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    });

    test('should sanitize sensitive data in logs', async () => {
      const originalEnv = process.env.ENABLE_DEBUG_LOGGING;
      process.env.ENABLE_DEBUG_LOGGING = 'true';
      
      client = new MercuryApiClient({ apiToken: mockApiToken });
      const paymentData = {
        accountId: '550e8400-e29b-41d4-a716-446655440000',
        recipientId: '550e8400-e29b-41d4-a716-446655440001',
        amount: 100.50,
        paymentMethod: 'ach' as const,
        electronicRoutingInfo: {
          accountNumber: '123456789',
          routingNumber: '987654321',
        },
      };

      mockAxiosInstance.post.mockResolvedValue({ data: {} });
      await client.sendPayment(paymentData);

      // Verify that sensitive data is not logged
      const logCalls = consoleLogSpy.mock.calls.flat().join(' ');
      expect(logCalls).not.toContain('123456789'); // account number
      expect(logCalls).not.toContain(mockApiToken); // API token

      process.env.ENABLE_DEBUG_LOGGING = originalEnv;
    });
  });
});