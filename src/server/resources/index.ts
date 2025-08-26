/**
 * Resources Index
 * Purpose: Export all resource handlers and provide unified resource management
 * This module coordinates all Mercury MCP resources
 */

import { AccountResourceHandler } from './accounts.js';
import { RecipientResourceHandler } from './recipients.js';
import { TransactionResourceHandler } from './transactions.js';
import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager } from '../auth/permissions.js';
import { CacheManager } from '../utils/cache.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

// Export individual handlers for testing
export { AccountResourceHandler } from './accounts.js';
export { RecipientResourceHandler } from './recipients.js';
export { TransactionResourceHandler } from './transactions.js';

/**
 * Unified resource manager that coordinates all Mercury resources
 */
export class MercuryResourceManager {
  private accountHandler: AccountResourceHandler;
  private recipientHandler: RecipientResourceHandler;
  private transactionHandler: TransactionResourceHandler;

  constructor(
    mercuryClient: MercuryApiClient,
    permissions: PermissionsManager,
    cache: CacheManager<any>
  ) {
    // Initialize all resource handlers
    this.accountHandler = new AccountResourceHandler(mercuryClient, permissions, cache);
    this.recipientHandler = new RecipientResourceHandler(mercuryClient, permissions, cache);
    this.transactionHandler = new TransactionResourceHandler(mercuryClient, permissions, cache);
  }

  /**
   * Register all resources with the MCP server using the new high-level API
   * Each resource is registered individually with its own callback
   */
  registerWithServer(server: McpServer): void {
    // Register each handler's resources
    this.accountHandler.registerResources(server);
    this.recipientHandler.registerResources(server);
    this.transactionHandler.registerResources(server);
  }

  /**
   * Get all handlers for direct access (useful for testing)
   */
  getHandlers() {
    return {
      accounts: this.accountHandler,
      recipients: this.recipientHandler,
      transactions: this.transactionHandler
    };
  }
}