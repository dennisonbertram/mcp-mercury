/**
 * Account Tools for Mercury MCP Server
 * Purpose: MCP tool handlers for account operations like getting balances and account details
 * Provides essential account information through tool interfaces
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
 * Account ID input schema
 */
const AccountIdInputSchema = z.object({
  accountId: z.string().describe('UUID of the Mercury account'),
});

/**
 * Empty input schema for tools that don't require parameters
 */
const EmptyInputSchema = z.object({});

/**
 * Handler for mercury_getAccountBalance tool
 * Gets the current balance for a specific Mercury account
 */
export async function handleGetAccountBalance(
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager,
  args: Record<string, unknown>
): Promise<ToolResponse> {
  try {
    // Check permissions
    if (!permissions.canPerform(Operation.READ_ACCOUNTS)) {
      throw new InsufficientPermissionsError('Cannot read account information');
    }

    // Validate input
    const { accountId } = AccountIdInputSchema.parse(args);

    // Get account data
    const accounts = await mercuryClient.getAccounts();
    const account = accounts.find(acc => acc.id === accountId);

    if (!account) {
      return {
        content: [{
          type: 'text',
          text: `Account with ID ${accountId} not found`
        }],
        isError: true
      };
    }

    // Format balance response
    const currentBalance = account.currentBalance.toLocaleString('en-US', { 
      style: 'currency', 
      currency: 'USD' 
    });
    const availableBalance = account.availableBalance.toLocaleString('en-US', { 
      style: 'currency', 
      currency: 'USD' 
    });

    return {
      content: [{
        type: 'text',
        text: `Account: ${account.name} (${account.accountNumber})
Current Balance: ${currentBalance}
Available Balance: ${availableBalance}
Status: ${account.status}
Type: ${account.type}`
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
        text: `Failed to get account balance: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
      isError: true
    };
  }
}

/**
 * Handler for mercury_listAccounts tool
 * Lists all Mercury accounts with basic information
 */
export async function handleListAccounts(
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager,
): Promise<ToolResponse> {
  try {
    // Check permissions
    if (!permissions.canPerform(Operation.READ_ACCOUNTS)) {
      throw new InsufficientPermissionsError('Cannot read account information');
    }

    // Get all accounts
    const accounts = await mercuryClient.getAccounts();

    if (accounts.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No accounts found'
        }]
      };
    }

    // Format accounts list
    const accountsList = accounts.map(account => {
      const currentBalance = account.currentBalance.toLocaleString('en-US', { 
        style: 'currency', 
        currency: 'USD' 
      });
      const availableBalance = account.availableBalance.toLocaleString('en-US', { 
        style: 'currency', 
        currency: 'USD' 
      });

      return `• ${account.name} (${account.accountNumber})
  ID: ${account.id}
  Current Balance: ${currentBalance}
  Available Balance: ${availableBalance}
  Status: ${account.status}
  Type: ${account.type}`;
    }).join('\n\n');

    const totalCurrentBalance = accounts.reduce((sum, acc) => sum + acc.currentBalance, 0);
    const totalAvailableBalance = accounts.reduce((sum, acc) => sum + acc.availableBalance, 0);

    return {
      content: [{
        type: 'text',
        text: `Mercury Accounts (${accounts.length} total):

${accountsList}

Total Current Balance: ${totalCurrentBalance.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
Total Available Balance: ${totalAvailableBalance.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}`
      }]
    };

  } catch (error) {
    return {
      content: [{
        type: 'text',
        text: `Failed to list accounts: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
      isError: true
    };
  }
}

/**
 * Handler for mercury_getTreasury tool
 * Gets treasury account information including balances
 */
export async function handleGetTreasury(
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager,
): Promise<ToolResponse> {
  try {
    // Check permissions
    if (!permissions.canPerform(Operation.READ_ACCOUNTS)) {
      throw new InsufficientPermissionsError('Cannot read treasury information');
    }

    // Get treasury data
    const response = await mercuryClient.getTreasury();
    const treasuryData = response.accounts;

    if (!treasuryData || treasuryData.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No treasury accounts found'
        }]
      };
    }

    // Format treasury response
    const treasuryAccount = treasuryData[0]; // Typically one treasury account
    const currentBalance = treasuryAccount.currentBalance.toLocaleString('en-US', { 
      style: 'currency', 
      currency: 'USD' 
    });
    const availableBalance = treasuryAccount.availableBalance.toLocaleString('en-US', { 
      style: 'currency', 
      currency: 'USD' 
    });

    return {
      content: [{
        type: 'text',
        text: `Treasury Account Information:

ID: ${treasuryAccount.id}
Status: ${treasuryAccount.status}
Current Balance: ${currentBalance}
Available Balance: ${availableBalance}
Created: ${new Date(treasuryAccount.createdAt).toLocaleDateString()}`
      }]
    };

  } catch (error) {
    return {
      content: [{
        type: 'text',
        text: `Failed to get treasury information: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
      isError: true
    };
  }
}

/**
 * Handler for mercury_getAccount tool
 * Gets detailed information for a specific Mercury account
 */
export async function handleGetAccount(
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager,
  args: Record<string, unknown>
): Promise<ToolResponse> {
  try {
    // Check permissions
    if (!permissions.canPerform(Operation.READ_ACCOUNTS)) {
      throw new InsufficientPermissionsError('Cannot read account information');
    }

    // Validate input
    const { accountId } = AccountIdInputSchema.parse(args);

    // Get account data
    const accounts = await mercuryClient.getAccounts();
    const account = accounts.find(acc => acc.id === accountId);

    if (!account) {
      return {
        content: [{
          type: 'text',
          text: `Account with ID ${accountId} not found`
        }],
        isError: true
      };
    }

    // Format detailed account response
    const currentBalance = account.currentBalance.toLocaleString('en-US', { 
      style: 'currency', 
      currency: 'USD' 
    });
    const availableBalance = account.availableBalance.toLocaleString('en-US', { 
      style: 'currency', 
      currency: 'USD' 
    });

    return {
      content: [{
        type: 'text',
        text: `Account Details:

Name: ${account.name}
Account Number: ${account.accountNumber}
Routing Number: ${account.routingNumber}
ID: ${account.id}
Status: ${account.status}
Type: ${account.type}
Kind: ${account.kind}
Legal Business Name: ${account.legalBusinessName}
Current Balance: ${currentBalance}
Available Balance: ${availableBalance}
Can Receive Transactions: ${account.canReceiveTransactions ?? 'Not specified'}
Nickname: ${account.nickname || 'None'}
Created: ${new Date(account.createdAt).toLocaleDateString()}`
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
        text: `Failed to get account details: ${error instanceof Error ? error.message : 'Unknown error'}`
      }],
      isError: true
    };
  }
}

/**
 * Register all account tools with the MCP server
 */
export function registerAccountTools(
  server: any, // Using 'any' to avoid complex MCP type imports
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): void {
  // Only register if user has read permissions
  if (!permissions.canPerform(Operation.READ_ACCOUNTS)) {
    return;
  }

  // Register mercury_getAccountBalance tool
  server.registerTool(
    'mercury_getAccountBalance',
    {
      title: 'Get Account Balance',
      description: 'Get current and available balance for a Mercury account',
      inputSchema: AccountIdInputSchema.shape,
    },
    async (input: any) => {
      return handleGetAccountBalance(mercuryClient, permissions, input);
    }
  );

  // Register mercury_listAccounts tool  
  server.registerTool(
    'mercury_listAccounts',
    {
      title: 'List Accounts',
      description: 'List all Mercury accounts with balances and basic information',
      inputSchema: EmptyInputSchema.shape,
    },
    async (_input: any) => {
      return handleListAccounts(mercuryClient, permissions);
    }
  );

  // Register mercury_getTreasury tool  
  server.registerTool(
    'mercury_getTreasury',
    {
      title: 'Get Treasury Balance',
      description: 'Get treasury account balance and information',
      inputSchema: EmptyInputSchema.shape,
    },
    async (_input: any) => {
      return handleGetTreasury(mercuryClient, permissions);
    }
  );

  // Register mercury_getAccount tool
  server.registerTool(
    'mercury_getAccount',
    {
      title: 'Get Account Details',
      description: 'Get detailed information for a specific Mercury account',
      inputSchema: AccountIdInputSchema.shape,
    },
    async (input: any) => {
      return handleGetAccount(mercuryClient, permissions, input);
    }
  );
}