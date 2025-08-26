/**
 * Permissions System Test Suite
 * Purpose: Tests for permission checking and capability exposure based on token permissions
 * 
 * We're testing:
 * 1. Permission level checking for specific operations
 * 2. Dynamic tool/resource filtering based on permissions
 * 3. Operation authorization logic
 * 4. MCP capability exposure
 */

import { PermissionsManager, PermissionLevel, Operation } from '../../../src/server/auth/permissions.js';
import { InsufficientPermissionsError } from '../../../src/server/utils/errors.js';

describe('PermissionsManager', () => {
  let permissionsManager: PermissionsManager;

  describe('Permission Checking', () => {
    describe('READ_ONLY permissions', () => {
      beforeEach(() => {
        permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      });

      it('should allow read operations', () => {
        expect(permissionsManager.canPerform(Operation.READ_ACCOUNTS)).toBe(true);
        expect(permissionsManager.canPerform(Operation.READ_RECIPIENTS)).toBe(true);
        expect(permissionsManager.canPerform(Operation.READ_TRANSACTIONS)).toBe(true);
        expect(permissionsManager.canPerform(Operation.READ_CARDS)).toBe(true);
      });

      it('should deny write operations', () => {
        expect(permissionsManager.canPerform(Operation.CREATE_RECIPIENT)).toBe(false);
        expect(permissionsManager.canPerform(Operation.SEND_PAYMENT)).toBe(false);
        expect(permissionsManager.canPerform(Operation.UPDATE_RECIPIENT)).toBe(false);
      });

      it('should throw error when attempting write operation', () => {
        expect(() => {
          permissionsManager.requirePermission(Operation.SEND_PAYMENT);
        }).toThrow(InsufficientPermissionsError);
        
        expect(() => {
          permissionsManager.requirePermission(Operation.CREATE_RECIPIENT);
        }).toThrow('Insufficient permissions for operation: CREATE_RECIPIENT');
      });

      it('should not throw error for read operations', () => {
        expect(() => {
          permissionsManager.requirePermission(Operation.READ_ACCOUNTS);
        }).not.toThrow();
      });
    });

    describe('READ_WRITE permissions', () => {
      beforeEach(() => {
        permissionsManager = new PermissionsManager(PermissionLevel.READ_WRITE);
      });

      it('should allow all read operations', () => {
        expect(permissionsManager.canPerform(Operation.READ_ACCOUNTS)).toBe(true);
        expect(permissionsManager.canPerform(Operation.READ_RECIPIENTS)).toBe(true);
        expect(permissionsManager.canPerform(Operation.READ_TRANSACTIONS)).toBe(true);
        expect(permissionsManager.canPerform(Operation.READ_CARDS)).toBe(true);
      });

      it('should allow all write operations', () => {
        expect(permissionsManager.canPerform(Operation.CREATE_RECIPIENT)).toBe(true);
        expect(permissionsManager.canPerform(Operation.SEND_PAYMENT)).toBe(true);
        expect(permissionsManager.canPerform(Operation.UPDATE_RECIPIENT)).toBe(true);
      });

      it('should not throw error for any operation', () => {
        expect(() => {
          permissionsManager.requirePermission(Operation.READ_ACCOUNTS);
        }).not.toThrow();
        
        expect(() => {
          permissionsManager.requirePermission(Operation.SEND_PAYMENT);
        }).not.toThrow();
      });
    });
  });

  describe('Tool Filtering', () => {
    it('should return only read tools for READ_ONLY permissions', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      
      const allTools = [
        { name: 'mercury_getAccounts', description: 'Get all accounts' },
        { name: 'mercury_getRecipients', description: 'Get all recipients' },
        { name: 'mercury_sendPayment', description: 'Send a payment' },
        { name: 'mercury_createRecipient', description: 'Create a recipient' },
      ];
      
      const filteredTools = permissionsManager.filterTools(allTools);
      
      expect(filteredTools).toHaveLength(2);
      expect(filteredTools.map(t => t.name)).toEqual([
        'mercury_getAccounts',
        'mercury_getRecipients'
      ]);
    });

    it('should return all tools for READ_WRITE permissions', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_WRITE);
      
      const allTools = [
        { name: 'mercury_getAccounts', description: 'Get all accounts' },
        { name: 'mercury_getRecipients', description: 'Get all recipients' },
        { name: 'mercury_sendPayment', description: 'Send a payment' },
        { name: 'mercury_createRecipient', description: 'Create a recipient' },
      ];
      
      const filteredTools = permissionsManager.filterTools(allTools);
      
      expect(filteredTools).toHaveLength(4);
      expect(filteredTools).toEqual(allTools);
    });

    it('should handle empty tool list', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      
      const filteredTools = permissionsManager.filterTools([]);
      
      expect(filteredTools).toEqual([]);
    });

    it('should filter tools based on operation mapping', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      
      const allTools = [
        { name: 'mercury_getAccount', description: 'Get account details' },
        { name: 'mercury_getAccountCards', description: 'Get account cards' },
        { name: 'mercury_updateRecipient', description: 'Update recipient' },
        { name: 'mercury_deleteRecipient', description: 'Delete recipient' },
      ];
      
      const filteredTools = permissionsManager.filterTools(allTools);
      
      // Should only include read operations
      expect(filteredTools).toHaveLength(2);
      expect(filteredTools.map(t => t.name)).toEqual([
        'mercury_getAccount',
        'mercury_getAccountCards'
      ]);
    });
  });

  describe('Resource Filtering', () => {
    it('should filter resources based on permissions', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      
      const allResources = [
        { uri: 'mercury://accounts', name: 'All Accounts', mimeType: 'application/json' },
        { uri: 'mercury://recipients', name: 'Recipients', mimeType: 'application/json' },
        { uri: 'mercury://payments/create', name: 'Create Payment', mimeType: 'application/json' },
      ];
      
      const filteredResources = permissionsManager.filterResources(allResources);
      
      // Should exclude payment creation resource
      expect(filteredResources).toHaveLength(2);
      expect(filteredResources.map(r => r.uri)).toEqual([
        'mercury://accounts',
        'mercury://recipients'
      ]);
    });

    it('should return all resources for READ_WRITE permissions', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_WRITE);
      
      const allResources = [
        { uri: 'mercury://accounts', name: 'All Accounts', mimeType: 'application/json' },
        { uri: 'mercury://recipients', name: 'Recipients', mimeType: 'application/json' },
        { uri: 'mercury://payments/create', name: 'Create Payment', mimeType: 'application/json' },
      ];
      
      const filteredResources = permissionsManager.filterResources(allResources);
      
      expect(filteredResources).toEqual(allResources);
    });
  });

  describe('Permission Level Info', () => {
    it('should return current permission level', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      expect(permissionsManager.getPermissionLevel()).toBe(PermissionLevel.READ_ONLY);
      
      permissionsManager = new PermissionsManager(PermissionLevel.READ_WRITE);
      expect(permissionsManager.getPermissionLevel()).toBe(PermissionLevel.READ_WRITE);
    });

    it('should provide human-readable permission description', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      expect(permissionsManager.getPermissionDescription()).toBe(
        'Read-only access: Can view accounts, recipients, and transactions'
      );
      
      permissionsManager = new PermissionsManager(PermissionLevel.READ_WRITE);
      expect(permissionsManager.getPermissionDescription()).toBe(
        'Read-write access: Can view and modify accounts, create recipients, and send payments'
      );
    });

    it('should list allowed operations', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      const allowedOps = permissionsManager.getAllowedOperations();
      
      expect(allowedOps).toContain(Operation.READ_ACCOUNTS);
      expect(allowedOps).toContain(Operation.READ_RECIPIENTS);
      expect(allowedOps).not.toContain(Operation.SEND_PAYMENT);
      expect(allowedOps).not.toContain(Operation.CREATE_RECIPIENT);
    });
  });

  describe('Operation Mapping', () => {
    it('should correctly map tool names to operations', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      
      expect(permissionsManager.getOperationForTool('mercury_getAccounts')).toBe(Operation.READ_ACCOUNTS);
      expect(permissionsManager.getOperationForTool('mercury_sendPayment')).toBe(Operation.SEND_PAYMENT);
      expect(permissionsManager.getOperationForTool('mercury_createRecipient')).toBe(Operation.CREATE_RECIPIENT);
      expect(permissionsManager.getOperationForTool('unknown_tool')).toBeUndefined();
    });

    it('should correctly map resource URIs to operations', () => {
      permissionsManager = new PermissionsManager(PermissionLevel.READ_ONLY);
      
      expect(permissionsManager.getOperationForResource('mercury://accounts')).toBe(Operation.READ_ACCOUNTS);
      expect(permissionsManager.getOperationForResource('mercury://payments/create')).toBe(Operation.SEND_PAYMENT);
      expect(permissionsManager.getOperationForResource('mercury://unknown')).toBeUndefined();
    });
  });
});