/**
 * Recipient Resources for MCP Server
 * Purpose: Expose Mercury payment recipient data through MCP resources with caching and permission checking
 * Provides read-only access to payment recipients
 */

import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager, Operation } from '../auth/permissions.js';
import { CacheManager } from '../utils/cache.js';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';

// Cache TTL constants (in milliseconds)
const RECIPIENTS_CACHE_TTL = 10 * 60 * 1000;  // 10 minutes for recipients

/**
 * Handler for recipient-related MCP resources
 * Manages recipient listing and recipient details
 */
export class RecipientResourceHandler {
  constructor(
    private mercuryClient: MercuryApiClient,
    private permissions: PermissionsManager,
    private cache: CacheManager<any>
  ) {}

  /**
   * Register all recipient resources with the MCP server using the new high-level API
   */
  registerResources(server: McpServer): void {
    // Only register resources if the user has permission
    if (!this.permissions.canPerform(Operation.READ_RECIPIENTS)) {
      return;
    }

    // Register static recipients list resource
    server.registerResource(
      'Payment Recipients',
      'mercury://recipients',
      {
        description: 'List all payment recipients',
        mimeType: 'application/json'
      },
      async (_uri) => this.getRecipientsList()
    );

    // Register recipient details template
    const recipientTemplate = new ResourceTemplate('mercury://recipient/{recipientId}', {
      list: undefined // No listing for this template
    });
    
    server.registerResource(
      'Recipient Details',
      recipientTemplate,
      {
        description: 'Get specific recipient details',
        mimeType: 'application/json'
      },
      async (_uri, variables) => this.getRecipientDetails(Array.isArray(variables.recipientId) ? variables.recipientId[0] : variables.recipientId)
    );
  }


  /**
   * Get all recipients list
   */
  private async getRecipientsList(): Promise<ReadResourceResult> {
    // Check permission
    this.permissions.requirePermission(Operation.READ_RECIPIENTS);

    // Try to get from cache or fetch fresh data
    const recipients = await this.cache.getOrSet(
      'recipients:all',
      () => this.mercuryClient.getRecipients(),
      RECIPIENTS_CACHE_TTL
    );

    return {
      contents: [{
        uri: 'mercury://recipients',
        text: JSON.stringify(recipients, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

  /**
   * Get specific recipient details
   * Note: Mercury API doesn't have a direct endpoint for single recipient,
   * so we fetch all and filter
   */
  private async getRecipientDetails(recipientId: string): Promise<ReadResourceResult> {
    // Check permission
    this.permissions.requirePermission(Operation.READ_RECIPIENTS);

    // Try to get from cache or fetch fresh data
    const cacheKey = `recipient:${recipientId}`;
    
    const recipient = await this.cache.getOrSet(
      cacheKey,
      async () => {
        // Fetch all recipients and find the specific one
        const recipients = await this.cache.getOrSet(
          'recipients:all',
          () => this.mercuryClient.getRecipients(),
          RECIPIENTS_CACHE_TTL
        );
        
        const found = recipients.find((r: any) => r.id === recipientId);
        if (!found) {
          throw new Error(`Recipient ${recipientId} not found`);
        }
        return found;
      },
      RECIPIENTS_CACHE_TTL
    );

    return {
      contents: [{
        uri: `mercury://recipient/${recipientId}`,
        text: JSON.stringify(recipient, null, 2),
        mimeType: 'application/json'
      }]
    };
  }

}