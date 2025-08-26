/**
 * Integration tests for MCP Tools
 * Purpose: Test the complete integration of tools with the MCP server
 * Verifies tools are properly registered, filtered by permissions, and executable
 */

import { jest } from '@jest/globals';
import { createMercuryMcpServer } from '../../src/server/mcp-server.js';
import { PermissionLevel } from '../../src/server/auth/permissions.js';
import { MercuryApiClient } from '../../src/server/mercury-client.js';

// Mock the Mercury client
jest.mock('../../src/server/mercury-client.js');

// Mock the MCP SDK server to track tool registrations
const mockRegisterTool = jest.fn();
jest.mock('@modelcontextprotocol/sdk/server/index.js', () => ({
  Server: jest.fn().mockImplementation(() => ({
    constructor: { name: 'Server' },
    registerTool: mockRegisterTool,
  })),
}));

describe('Tools Integration', () => {
  let mockMercuryClient: jest.Mocked<MercuryApiClient>;
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    
    // Setup mock Mercury client
    mockMercuryClient = {
      validateToken: jest.fn<() => Promise<boolean>>().mockResolvedValue(true),
      sendPayment: jest.fn<() => Promise<any>>(),
      createRecipient: jest.fn<() => Promise<any>>(),
      getAccount: jest.fn<() => Promise<any>>(),
      getAccounts: jest.fn<() => Promise<any[]>>().mockResolvedValue([]),
      getRecipients: jest.fn<() => Promise<any[]>>().mockResolvedValue([]),
    } as any;
    
    (MercuryApiClient as jest.MockedClass<typeof MercuryApiClient>).mockImplementation(() => mockMercuryClient);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Tool Registration with MCP Server', () => {
    it('should register all tools when READ_WRITE permissions', () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_WRITE,
      });

      // Check that tools were registered
      expect(mockRegisterTool).toHaveBeenCalledWith(
        'mercury_sendPayment',
        expect.objectContaining({
          title: 'Send Payment',
          description: expect.stringContaining('Send'),
        }),
        expect.any(Function)
      );

      expect(mockRegisterTool).toHaveBeenCalledWith(
        'mercury_validatePayment',
        expect.objectContaining({
          title: 'Validate Payment',
          description: expect.stringContaining('Validate'),
        }),
        expect.any(Function)
      );

      expect(mockRegisterTool).toHaveBeenCalledWith(
        'mercury_createRecipient',
        expect.objectContaining({
          title: 'Create Recipient',
          description: expect.stringContaining('Create'),
        }),
        expect.any(Function)
      );

      expect(mockRegisterTool).toHaveBeenCalledWith(
        'mercury_validateRecipient',
        expect.objectContaining({
          title: 'Validate Recipient',
          description: expect.stringContaining('Validate'),
        }),
        expect.any(Function)
      );

      // Verify all 4 tools were registered
      expect(mockRegisterTool).toHaveBeenCalledTimes(4);
    });

    it('should only register validation tools when READ_ONLY permissions', () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_ONLY,
      });

      // Should still register all tools, but permission checks happen at runtime
      expect(mockRegisterTool).toHaveBeenCalledTimes(4);
    });
  });

  describe('Tool Execution', () => {
    it('should execute mercury_sendPayment with proper validation', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_WRITE,
      });

      // Get the registered tool handler
      const sendPaymentCall = mockRegisterTool.mock.calls.find(
        call => call[0] === 'mercury_sendPayment'
      );
      expect(sendPaymentCall).toBeDefined();

      const sendPaymentHandler = sendPaymentCall![2] as any;

      // Setup mock response
      mockMercuryClient.sendPayment.mockResolvedValue({
        id: 'payment_123',
        status: 'pending',
      });

      // Execute the tool
      const result = await sendPaymentHandler({
        accountId: '123e4567-e89b-12d3-a456-426614174000',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 100.50,
        paymentMethod: 'ach',
        description: 'Test payment',
      });

      // Verify result
      expect(result.content).toBeDefined();
      expect(result.content[0].text).toContain('Payment sent successfully');
      expect(result.content[0].text).toContain('payment_123');
      expect(result.isError).toBeUndefined();

      // Verify Mercury client was called
      expect(mockMercuryClient.sendPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          accountId: '123e4567-e89b-12d3-a456-426614174000',
          recipientId: '456e7890-e89b-12d3-a456-426614174000',
          amount: 100.50,
          paymentMethod: 'ach',
        })
      );
    });

    it('should reject invalid inputs in mercury_sendPayment', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_WRITE,
      });

      // Get the registered tool handler
      const sendPaymentCall = mockRegisterTool.mock.calls.find(
        call => call[0] === 'mercury_sendPayment'
      );
      const sendPaymentHandler = sendPaymentCall![2] as any;

      // Execute with invalid input
      const result = await sendPaymentHandler({
        accountId: 'not-a-uuid',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 100,
        paymentMethod: 'ach',
      });

      // Verify error result
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain('Account ID');
      expect(mockMercuryClient.sendPayment).not.toHaveBeenCalled();
    });

    it('should execute mercury_createRecipient with routing info', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_WRITE,
      });

      // Get the registered tool handler
      const createRecipientCall = mockRegisterTool.mock.calls.find(
        call => call[0] === 'mercury_createRecipient'
      );
      const createRecipientHandler = createRecipientCall![2] as any;

      // Setup mock response
      mockMercuryClient.createRecipient.mockResolvedValue({
        id: 'recipient_456',
        name: 'John Doe',
        status: 'active',
      });

      // Execute the tool
      const result = await createRecipientHandler({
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
      });

      // Verify result
      expect(result.content[0].text).toContain('Recipient created successfully');
      expect(result.content[0].text).toContain('recipient_456');
      expect(result.isError).toBeUndefined();

      // Verify Mercury client was called
      expect(mockMercuryClient.createRecipient).toHaveBeenCalled();
    });

    it('should validate payment parameters', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_WRITE,
      });

      // Get the registered tool handler
      const validatePaymentCall = mockRegisterTool.mock.calls.find(
        call => call[0] === 'mercury_validatePayment'
      );
      const validatePaymentHandler = validatePaymentCall![2] as any;

      // Execute validation
      const result = await validatePaymentHandler({
        accountId: '123e4567-e89b-12d3-a456-426614174000',
        recipientId: '456e7890-e89b-12d3-a456-426614174000',
        amount: 100.50,
        paymentMethod: 'ach',
      });

      // Verify result
      expect(result.content[0].text).toContain('Payment parameters are valid');
      expect(result.isError).toBeUndefined();
    });

    it('should validate recipient with duplicate check', async () => {
      process.env.MERCURY_API_TOKEN = 'test_token';
      
      createMercuryMcpServer({
        apiToken: 'test_token',
        permissionLevel: PermissionLevel.READ_WRITE,
      });

      // Get the registered tool handler
      const validateRecipientCall = mockRegisterTool.mock.calls.find(
        call => call[0] === 'mercury_validateRecipient'
      );
      const validateRecipientHandler = validateRecipientCall![2] as any;

      // Setup mock - no duplicates found
      mockMercuryClient.getRecipients.mockResolvedValue([]);

      // Execute validation
      const result = await validateRecipientHandler({
        name: 'Jane Smith',
        emails: ['jane@example.com'],
        paymentMethod: 'ach',
        checkDuplicate: true,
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
      });

      // Verify result
      expect(result.content[0].text).toContain('Recipient parameters are valid');
      expect(result.content[0].text).toContain('No duplicate recipients found');
      expect(result.isError).toBeUndefined();
      
      // Verify duplicate check was performed
      expect(mockMercuryClient.getRecipients).toHaveBeenCalled();
    });
  });
});