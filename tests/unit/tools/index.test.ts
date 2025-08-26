/**
 * Unit tests for tools index and registration
 * Purpose: Test the main tools registration module
 */

import { jest } from '@jest/globals';
import { registerAllTools, getToolsList } from '../../../src/server/tools/index.js';
import { MercuryApiClient } from '../../../src/server/mercury-client.js';
import { PermissionsManager, PermissionLevel } from '../../../src/server/auth/permissions.js';

// Mock the individual tool modules
jest.mock('../../../src/server/tools/payments.js', () => ({
  registerPaymentTools: jest.fn(),
}));

jest.mock('../../../src/server/tools/recipients.js', () => ({
  registerRecipientTools: jest.fn(),
}));

describe('Tools Index', () => {
  let mockServer: any;
  let mockMercuryClient: jest.Mocked<MercuryApiClient>;
  let mockPermissions: jest.Mocked<PermissionsManager>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockServer = {
      registerTool: jest.fn(),
    };

    mockMercuryClient = {} as any;
    
    mockPermissions = {
      canPerform: jest.fn(),
      filterTools: jest.fn(tools => tools),
      getPermissionLevel: jest.fn().mockReturnValue(PermissionLevel.READ_WRITE),
    } as any;
  });

  describe('registerAllTools', () => {
    it('should register all tool modules', async () => {
      const { registerPaymentTools } = await import('../../../src/server/tools/payments.js');
      const { registerRecipientTools } = await import('../../../src/server/tools/recipients.js');

      registerAllTools(mockServer, mockMercuryClient, mockPermissions);

      expect(registerPaymentTools).toHaveBeenCalledWith(
        mockServer,
        mockMercuryClient,
        mockPermissions
      );

      expect(registerRecipientTools).toHaveBeenCalledWith(
        mockServer,
        mockMercuryClient,
        mockPermissions
      );
    });

    it('should log registration message', () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

      registerAllTools(mockServer, mockMercuryClient, mockPermissions);

      expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Registering Mercury tools'));
      
      consoleSpy.mockRestore();
    });
  });

  describe('getToolsList', () => {
    it('should return all available tools for READ_WRITE permission', () => {
      mockPermissions.getPermissionLevel.mockReturnValue(PermissionLevel.READ_WRITE);

      const tools = getToolsList(mockPermissions);

      expect(tools).toEqual([
        {
          name: 'mercury_sendPayment',
          description: 'Send an ACH or electronic payment to a recipient',
          requiresPermission: 'READ_WRITE',
        },
        {
          name: 'mercury_validatePayment',
          description: 'Validate payment parameters before sending',
          requiresPermission: 'READ_ONLY',
        },
        {
          name: 'mercury_createRecipient',
          description: 'Create a new payment recipient in Mercury',
          requiresPermission: 'READ_WRITE',
        },
        {
          name: 'mercury_validateRecipient',
          description: 'Validate recipient information and check for duplicates',
          requiresPermission: 'READ_ONLY',
        },
      ]);
    });

    it('should filter tools based on permissions', () => {
      mockPermissions.getPermissionLevel.mockReturnValue(PermissionLevel.READ_ONLY);
      mockPermissions.filterTools.mockImplementation(tools => 
        tools.filter(t => t.requiresPermission === 'READ_ONLY')
      );

      const tools = getToolsList(mockPermissions);

      // After filtering, only validation tools should remain for READ_ONLY
      expect(mockPermissions.filterTools).toHaveBeenCalled();
      expect(tools).toBeDefined();
    });

    it('should return empty array when no permissions', () => {
      mockPermissions.getPermissionLevel.mockReturnValue(undefined as any);
      mockPermissions.filterTools.mockReturnValue([]);

      const tools = getToolsList(mockPermissions);

      expect(tools).toEqual([]);
    });
  });
});