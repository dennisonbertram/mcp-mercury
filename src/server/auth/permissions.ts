/**
 * Permissions System for Mercury MCP Server
 * Purpose: Dynamic capability exposure and operation authorization based on token permissions
 * 
 * This module handles:
 * - Permission checking for specific operations
 * - Tool and resource filtering based on permissions
 * - Operation authorization enforcement
 * - MCP capability exposure management
 */

import { InsufficientPermissionsError } from '../utils/errors.js';

/**
 * Permission levels supported by the system
 */
export enum PermissionLevel {
  READ_ONLY = 'READ_ONLY',
  READ_WRITE = 'READ_WRITE',
  ADMIN = 'ADMIN',  // Full administrative access
}

/**
 * Operations that can be performed on Mercury API
 */
export enum Operation {
  // Read operations
  READ_ACCOUNTS = 'READ_ACCOUNTS',
  READ_RECIPIENTS = 'READ_RECIPIENTS',
  READ_TRANSACTIONS = 'READ_TRANSACTIONS',
  READ_CARDS = 'READ_CARDS',
  
  // Write operations
  CREATE_RECIPIENT = 'CREATE_RECIPIENT',
  UPDATE_RECIPIENT = 'UPDATE_RECIPIENT',
  DELETE_RECIPIENT = 'DELETE_RECIPIENT',
  SEND_PAYMENT = 'SEND_PAYMENT',
}

/**
 * Tool definition for MCP
 */
interface Tool {
  name: string;
  description: string;
  [key: string]: any;
}

/**
 * Resource definition for MCP
 */
interface Resource {
  uri: string;
  name: string;
  mimeType: string;
  [key: string]: any;
}

/**
 * Manages permissions and capability exposure for Mercury operations
 */
export class PermissionsManager {
  // Operations that require only READ permissions
  private static readonly READ_OPERATIONS = new Set<Operation>([
    Operation.READ_ACCOUNTS,
    Operation.READ_RECIPIENTS,
    Operation.READ_TRANSACTIONS,
    Operation.READ_CARDS,
  ]);

  // Operations that require WRITE permissions
  private static readonly WRITE_OPERATIONS = new Set<Operation>([
    Operation.CREATE_RECIPIENT,
    Operation.UPDATE_RECIPIENT,
    Operation.DELETE_RECIPIENT,
    Operation.SEND_PAYMENT,
  ]);

  // Tool name to operation mapping
  private static readonly TOOL_OPERATION_MAP: Map<string, Operation> = new Map([
    // Read tools
    ['mercury_getAccounts', Operation.READ_ACCOUNTS],
    ['mercury_getAccount', Operation.READ_ACCOUNTS],
    ['mercury_getAccountCards', Operation.READ_CARDS],
    ['mercury_getRecipients', Operation.READ_RECIPIENTS],
    
    // Write tools
    ['mercury_sendPayment', Operation.SEND_PAYMENT],
    ['mercury_createRecipient', Operation.CREATE_RECIPIENT],
    ['mercury_updateRecipient', Operation.UPDATE_RECIPIENT],
    ['mercury_deleteRecipient', Operation.DELETE_RECIPIENT],
  ]);

  // Resource URI to operation mapping
  private static readonly RESOURCE_OPERATION_MAP: Map<string, Operation> = new Map([
    // Read resources
    ['mercury://accounts', Operation.READ_ACCOUNTS],
    ['mercury://recipients', Operation.READ_RECIPIENTS],
    ['mercury://transactions', Operation.READ_TRANSACTIONS],
    ['mercury://cards', Operation.READ_CARDS],
    
    // Write resources
    ['mercury://payments/create', Operation.SEND_PAYMENT],
    ['mercury://recipients/create', Operation.CREATE_RECIPIENT],
  ]);

  constructor(private permissionLevel: PermissionLevel) {}

  /**
   * Check if an operation is allowed with current permissions
   */
  canPerform(operation: Operation): boolean {
    if (this.permissionLevel === PermissionLevel.ADMIN || 
        this.permissionLevel === PermissionLevel.READ_WRITE) {
      // ADMIN and READ_WRITE can perform all operations
      return true;
    }
    
    // READ_ONLY can only perform read operations
    return PermissionsManager.READ_OPERATIONS.has(operation);
  }

  /**
   * Require permission for an operation, throwing if insufficient
   * @throws {InsufficientPermissionsError} If permission is denied
   */
  requirePermission(operation: Operation): void {
    if (!this.canPerform(operation)) {
      throw new InsufficientPermissionsError(operation);
    }
  }

  /**
   * Filter tools based on current permissions
   * Only returns tools that the current permission level can execute
   */
  filterTools(tools: Tool[]): Tool[] {
    return tools.filter(tool => {
      const operation = this.getOperationForTool(tool.name);
      
      // If we don't know about this tool, include it if we have write or admin permissions
      if (!operation) {
        return this.permissionLevel === PermissionLevel.READ_WRITE || 
               this.permissionLevel === PermissionLevel.ADMIN;
      }
      
      return this.canPerform(operation);
    });
  }

  /**
   * Filter resources based on current permissions
   * Only returns resources that the current permission level can access
   */
  filterResources(resources: Resource[]): Resource[] {
    return resources.filter(resource => {
      const operation = this.getOperationForResource(resource.uri);
      
      // If we don't know about this resource, include it if we have write or admin permissions
      if (!operation) {
        return this.permissionLevel === PermissionLevel.READ_WRITE || 
               this.permissionLevel === PermissionLevel.ADMIN;
      }
      
      return this.canPerform(operation);
    });
  }

  /**
   * Get the current permission level
   */
  getPermissionLevel(): PermissionLevel {
    return this.permissionLevel;
  }

  /**
   * Get a human-readable description of current permissions
   */
  getPermissionDescription(): string {
    if (this.permissionLevel === PermissionLevel.ADMIN) {
      return 'Admin access: Full access to all Mercury API features and administrative functions';
    }
    if (this.permissionLevel === PermissionLevel.READ_WRITE) {
      return 'Read-write access: Can view and modify accounts, create recipients, and send payments';
    }
    return 'Read-only access: Can view accounts, recipients, and transactions';
  }

  /**
   * Get list of operations allowed with current permissions
   */
  getAllowedOperations(): Operation[] {
    if (this.permissionLevel === PermissionLevel.ADMIN || 
        this.permissionLevel === PermissionLevel.READ_WRITE) {
      // Return all operations
      return [
        ...Array.from(PermissionsManager.READ_OPERATIONS),
        ...Array.from(PermissionsManager.WRITE_OPERATIONS),
      ];
    }
    
    // Return only read operations
    return Array.from(PermissionsManager.READ_OPERATIONS);
  }

  /**
   * Get the operation associated with a tool name
   */
  getOperationForTool(toolName: string): Operation | undefined {
    return PermissionsManager.TOOL_OPERATION_MAP.get(toolName);
  }

  /**
   * Get the operation associated with a resource URI
   */
  getOperationForResource(resourceUri: string): Operation | undefined {
    return PermissionsManager.RESOURCE_OPERATION_MAP.get(resourceUri);
  }

  /**
   * Check if we're in strict mode (fail closed on unknown operations)
   */
  isStrictMode(): boolean {
    return process.env.MERCURY_PERMISSIONS_STRICT === 'true';
  }

  /**
   * Get the internal permission level
   */
  get level(): PermissionLevel {
    return this.permissionLevel;
  }

  /**
   * Check if user has read permissions
   */
  canRead(): boolean {
    // All permission levels can read
    return true;
  }

  /**
   * Check if user has write permissions
   */
  canWrite(): boolean {
    return this.permissionLevel === PermissionLevel.READ_WRITE || 
           this.permissionLevel === PermissionLevel.ADMIN;
  }

  /**
   * Check if user has admin permissions
   */
  canAdmin(): boolean {
    return this.permissionLevel === PermissionLevel.ADMIN;
  }
}