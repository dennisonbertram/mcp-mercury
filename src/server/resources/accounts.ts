/**
 * Account Resources for MCP Server
 * Purpose: Expose Mercury account data through MCP resources with caching and permission checking
 * Provides read-only access to accounts, account details, and cards
 */

import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager, Operation } from '../auth/permissions.js';
import { CacheManager } from '../utils/cache.js';
import { ValidationError } from '../utils/errors.js';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';

// Cache TTL constants (in milliseconds)
const ACCOUNT_CACHE_TTL = 5 * 60 * 1000;    // 5 minutes for accounts
const CARDS_CACHE_TTL = 60 * 1000;          // 1 minute for cards

/**
 * Handler for account-related MCP resources
 * Manages account listing, account details, and card information
 */
export class AccountResourceHandler {
  constructor(
    private mercuryClient: MercuryApiClient,
    private permissions: PermissionsManager,
    private cache: CacheManager<any>
  ) {}

  /**
   * Register all account resources with the MCP server using the new high-level API
   */
  registerResources(server: McpServer): void {
    // Only register resources if the user has permission
    if (!this.permissions.canPerform(Operation.READ_ACCOUNTS)) {
      return;
    }

    // Register static accounts list resource
    server.registerResource(
      'Mercury Accounts',
      'mercury://accounts',
      {
        description: 'List all Mercury bank accounts',
        mimeType: 'application/json'
      },
      async (_uri) => this.getAccountsList()
    );

    // Register account details template
    const accountTemplate = new ResourceTemplate('mercury://account/{accountId}', {
      list: undefined // No listing for this template
    });
    
    server.registerResource(
      'Mercury Account',
      accountTemplate,
      {
        description: 'Get specific account details',
        mimeType: 'application/json'
      },
      async (_uri, variables) => this.getAccountDetails(Array.isArray(variables.accountId) ? variables.accountId[0] : variables.accountId)
    );

    // Register account cards template
    const cardsTemplate = new ResourceTemplate('mercury://account/{accountId}/cards', {
      list: undefined // No listing for this template
    });
    
    server.registerResource(
      'Account Cards',
      cardsTemplate,
      {
        description: 'Get cards for specific account',
        mimeType: 'application/json'
      },
      async (_uri, variables) => this.getAccountCards(Array.isArray(variables.accountId) ? variables.accountId[0] : variables.accountId)
    );
  }


  /**
   * Get all accounts list
   */
  private async getAccountsList(): Promise<ReadResourceResult> {
    // Check permission
    this.permissions.requirePermission(Operation.READ_ACCOUNTS);

    // Try to get from cache or fetch fresh data
    const accounts = await this.cache.getOrSet(
      'accounts:all',
      () => this.mercuryClient.getAccounts(),
      ACCOUNT_CACHE_TTL
    );

    return {
      contents: [{
        uri: 'mercury://accounts',
        text: JSON.stringify(accounts, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

  /**
   * Get specific account details
   */
  private async getAccountDetails(accountId: string): Promise<ReadResourceResult> {
    // Validate input
    if (!accountId) {
      throw new ValidationError('accountId', 'Account ID is required');
    }

    // Check permission
    this.permissions.requirePermission(Operation.READ_ACCOUNTS);

    // Try to get from cache or fetch fresh data
    const cacheKey = `account:${accountId}`;
    const account = await this.cache.getOrSet(
      cacheKey,
      () => this.mercuryClient.getAccount(accountId),
      ACCOUNT_CACHE_TTL
    );

    return {
      contents: [{
        uri: `mercury://account/${accountId}`,
        text: JSON.stringify(account, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

  /**
   * Get cards for specific account
   */
  private async getAccountCards(accountId: string): Promise<ReadResourceResult> {
    // Validate input
    if (!accountId) {
      throw new ValidationError('accountId', 'Account ID is required');
    }

    // Check permission
    this.permissions.requirePermission(Operation.READ_CARDS);

    // Try to get from cache or fetch fresh data with shorter TTL for cards
    const cacheKey = `cards:${accountId}`;
    const cards = await this.cache.getOrSet(
      cacheKey,
      () => this.mercuryClient.getAccountCards(accountId),
      CARDS_CACHE_TTL
    );

    return {
      contents: [{
        uri: `mercury://account/${accountId}/cards`,
        text: JSON.stringify(cards, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

}