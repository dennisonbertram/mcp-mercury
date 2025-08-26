/**
 * Transaction Resources for MCP Server
 * Purpose: Expose Mercury transaction history through MCP resources with caching and permission checking
 * Provides read-only access to transaction history
 */

import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager, Operation } from '../auth/permissions.js';
import { CacheManager } from '../utils/cache.js';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';

// Cache TTL constants (in milliseconds)
const TRANSACTIONS_CACHE_TTL = 2 * 60 * 1000;  // 2 minutes for transactions (fresher data)

/**
 * Handler for transaction-related MCP resources
 * Manages transaction history and transaction details
 */
export class TransactionResourceHandler {
  constructor(
    private mercuryClient: MercuryApiClient,
    private permissions: PermissionsManager,
    private cache: CacheManager<any>
  ) {}

  /**
   * Register all transaction resources with the MCP server using the new high-level API
   */
  registerResources(server: McpServer): void {
    // Only register resources if the user has permission
    if (!this.permissions.canPerform(Operation.READ_TRANSACTIONS)) {
      return;
    }

    // Register account transactions template
    const accountTransactionsTemplate = new ResourceTemplate('mercury://account/{accountId}/transactions', {
      list: undefined // No listing for this template
    });
    
    server.registerResource(
      'Account Transactions',
      accountTransactionsTemplate,
      {
        description: 'Get transaction history for specific account',
        mimeType: 'application/json'
      },
      async (_uri, variables) => this.getAccountTransactions(Array.isArray(variables.accountId) ? variables.accountId[0] : variables.accountId)
    );

    // Register transaction details template
    const transactionTemplate = new ResourceTemplate('mercury://transaction/{transactionId}', {
      list: undefined // No listing for this template
    });
    
    server.registerResource(
      'Transaction Details',
      transactionTemplate,
      {
        description: 'Get specific transaction details',
        mimeType: 'application/json'
      },
      async (_uri, variables) => this.getTransactionDetails(Array.isArray(variables.transactionId) ? variables.transactionId[0] : variables.transactionId)
    );
  }

  /**
   * Get transactions for a specific account
   * Note: Mercury API doesn't have a direct transaction listing endpoint yet,
   * so this is prepared for future API expansion
   */
  private async getAccountTransactions(accountId: string): Promise<ReadResourceResult> {
    // Check permission
    this.permissions.requirePermission(Operation.READ_TRANSACTIONS);

    // Try to get from cache or fetch fresh data
    const cacheKey = `transactions:${accountId}`;
    const transactions = await this.cache.getOrSet(
      cacheKey,
      async () => {
        // Note: This method doesn't exist in the current Mercury API client
        // It's prepared for when Mercury adds transaction endpoints
        // For now, we'll handle it gracefully
        if (typeof (this.mercuryClient as any).getTransactions === 'function') {
          return (this.mercuryClient as any).getTransactions(accountId);
        }
        // Return empty array if method doesn't exist yet
        return [];
      },
      TRANSACTIONS_CACHE_TTL
    );

    return {
      contents: [{
        uri: `mercury://account/${accountId}/transactions`,
        text: JSON.stringify(transactions, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

  /**
   * Get specific transaction details
   * Note: Mercury API doesn't have a direct transaction details endpoint yet,
   * so this is prepared for future API expansion
   */
  private async getTransactionDetails(transactionId: string): Promise<ReadResourceResult> {
    // Check permission
    this.permissions.requirePermission(Operation.READ_TRANSACTIONS);

    // Try to get from cache or fetch fresh data
    const cacheKey = `transaction:${transactionId}`;
    const transaction = await this.cache.getOrSet(
      cacheKey,
      async () => {
        // Note: This method doesn't exist in the current Mercury API client
        // It's prepared for when Mercury adds transaction endpoints
        if (typeof (this.mercuryClient as any).getTransaction === 'function') {
          return (this.mercuryClient as any).getTransaction(transactionId);
        }
        // Throw error if method doesn't exist and we're trying to get a specific transaction
        throw new Error(`Transaction ${transactionId} not found`);
      },
      TRANSACTIONS_CACHE_TTL
    );

    return {
      contents: [{
        uri: `mercury://transaction/${transactionId}`,
        text: JSON.stringify(transaction, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

}