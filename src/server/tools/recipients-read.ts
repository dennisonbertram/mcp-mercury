/**
 * Recipient Read Tools for Mercury MCP Server  
 * Purpose: MCP tool handlers for reading recipient information
 * Provides essential recipient data through tool interfaces
 */

import { z } from 'zod';
import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager, Operation } from '../auth/permissions.js';
import { InsufficientPermissionsError } from '../utils/errors.js';

/**
 * Tool response format for MCP - matches CallToolResult from MCP SDK
 */
interface ToolResponse {
  [x: string]: unknown;
  content: Array<{
    type: 'text';
    text: string;
  }>;
  isError?: boolean;
}

/**
 * Recipient ID input schema
 */
const RecipientIdInputSchema = z.object({
  recipientId: z.string().uuid().describe('UUID of the Mercury recipient'),
});

/**
 * Empty input schema for tools that don't require parameters
 */
const EmptyInputSchema = z.object({});

/**
 * Handler for mercury_listRecipients tool
 * Lists all Mercury recipients with basic information
 */
export async function handleListRecipients(
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager,
): Promise<ToolResponse> {
  try {
    // Check permissions
    if (!permissions.canPerform(Operation.READ_RECIPIENTS)) {
      throw new InsufficientPermissionsError('Cannot read recipient information');
    }

    // Get all recipients
    const recipients = await mercuryClient.getRecipients();

    if (recipients.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No recipients found'
        }]
      };
    }

    // Format recipients list
    const recipientsList = recipients.map(recipient => {
      const lastPaidDate = recipient.dateLastPaid 
        ? new Date(recipient.dateLastPaid).toLocaleDateString()
        : 'Never';

      return `• ${recipient.name}${recipient.nickname ? ` (${recipient.nickname})` : ''}
  ID: ${recipient.id}
  Email: ${recipient.contactEmail}
  Emails: ${recipient.emails.join(', ')}
  Payment Method: ${recipient.defaultPaymentMethod}
  Last Paid: ${lastPaidDate}
  Status: ${recipient.status}
  Business: ${recipient.isBusiness ? 'Yes' : 'No'}`;
    }).join('\n\n');

    return {
      content: [{
        type: 'text',
        text: `Mercury Recipients (${recipients.length} total):

${recipientsList}`
      }]
    };

  } catch (error) {
    return {
      content: [{
        type: 'text',
        text: `Failed to list recipients: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
      isError: true
    };
  }
}

/**
 * Handler for mercury_getRecipient tool
 * Gets detailed information for a specific Mercury recipient
 */
export async function handleGetRecipient(
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager,
  args: Record<string, unknown>
): Promise<ToolResponse> {
  try {
    // Check permissions
    if (!permissions.canPerform(Operation.READ_RECIPIENTS)) {
      throw new InsufficientPermissionsError('Cannot read recipient information');
    }

    // Validate input
    const { recipientId } = RecipientIdInputSchema.parse(args);

    // Get recipient data
    const recipients = await mercuryClient.getRecipients();
    const recipient = recipients.find(rec => rec.id === recipientId);

    if (!recipient) {
      return {
        content: [{
          type: 'text',
          text: `Recipient with ID ${recipientId} not found`
        }],
        isError: true
      };
    }

    // Format detailed recipient response
    const lastPaidDate = recipient.dateLastPaid 
      ? new Date(recipient.dateLastPaid).toLocaleDateString()
      : 'Never';

    let routingInfo = '';
    if (recipient.electronicRoutingInfo) {
      const routing = recipient.electronicRoutingInfo;
      routingInfo = `
Electronic Routing Information:
  Bank: ${routing.bankName}
  Routing Number: ${routing.routingNumber}
  Account Number: ${routing.accountNumber}
  Account Type: ${routing.electronicAccountType}
  Bank Address: ${routing.address.address1}${routing.address.address2 ? `, ${routing.address.address2}` : ''}, ${routing.address.city}, ${routing.address.region} ${routing.address.postalCode}`;
    }

    if (recipient.domesticWireRoutingInfo) {
      const wire = recipient.domesticWireRoutingInfo;
      routingInfo += `
Domestic Wire Routing Information:
  Bank: ${wire.bankName}
  Routing Number: ${wire.routingNumber}
  Account Number: ${wire.accountNumber}
  Bank Address: ${wire.address.address1}${wire.address.address2 ? `, ${wire.address.address2}` : ''}, ${wire.address.city}, ${wire.address.region} ${wire.address.postalCode}`;
    }

    return {
      content: [{
        type: 'text',
        text: `Recipient Details:

Name: ${recipient.name}
Nickname: ${recipient.nickname || 'None'}
ID: ${recipient.id}
Status: ${recipient.status}
Contact Email: ${recipient.contactEmail}
All Emails: ${recipient.emails.join(', ')}
Business: ${recipient.isBusiness ? 'Yes' : 'No'}
Default Payment Method: ${recipient.defaultPaymentMethod}
Last Paid: ${lastPaidDate}

Default Address:
${recipient.defaultAddress.address1}${recipient.defaultAddress.address2 ? `, ${recipient.defaultAddress.address2}` : ''}
${recipient.defaultAddress.city}, ${recipient.defaultAddress.region} ${recipient.defaultAddress.postalCode}
${recipient.defaultAddress.country || 'US'}${routingInfo}`
      }]
    };

  } catch (error) {
    if (error instanceof z.ZodError) {
      return {
        content: [{
          type: 'text',
          text: `Invalid input: ${error.errors.map(e => e.message).join(', ')}`
        }],
        isError: true
      };
    }

    return {
      content: [{
        type: 'text',
        text: `Failed to get recipient details: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
      isError: true
    };
  }
}

/**
 * Register all recipient read tools with the MCP server
 */
export function registerRecipientReadTools(
  server: any, // Using 'any' to avoid complex MCP type imports
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): void {
  // Only register if user has read permissions
  if (!permissions.canPerform(Operation.READ_RECIPIENTS)) {
    return;
  }

  // Register mercury_listRecipients tool  
  server.registerTool(
    'mercury_listRecipients',
    {
      title: 'List Recipients',
      description: 'List all Mercury payment recipients with basic information',
      inputSchema: EmptyInputSchema.shape,
    },
    async (_input: any) => {
      return handleListRecipients(mercuryClient, permissions);
    }
  );

  // Register mercury_getRecipient tool
  server.registerTool(
    'mercury_getRecipient',
    {
      title: 'Get Recipient Details',
      description: 'Get detailed information for a specific Mercury recipient',
      inputSchema: RecipientIdInputSchema.shape,
    },
    async (input: any) => {
      return handleGetRecipient(mercuryClient, permissions, input);
    }
  );
}