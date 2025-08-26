/**
 * Payment Tools for Mercury MCP Server
 * Purpose: MCP tool handlers for sending and validating payments
 * Integrates with Mercury API to execute ACH payments and validate payment parameters
 */

import { z } from 'zod';
import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager, Operation } from '../auth/permissions.js';
import { validatePaymentInput } from './validation.js';
import { InsufficientPermissionsError } from '../utils/errors.js';
import { PaymentMethodSchema } from '../utils/schemas.js';

/**
 * Tool response format for MCP
 */
interface ToolResponse {
  content: Array<{
    type: 'text';
    text: string;
  }>;
  isError?: boolean;
}

/**
 * Payment input schema for MCP tool
 */
const PaymentToolInputSchema = z.object({
  accountId: z.string().describe('UUID of the account to send payment from'),
  recipientId: z.string().describe('UUID of the recipient'),
  amount: z.number().describe('Payment amount in USD'),
  paymentMethod: PaymentMethodSchema.describe('Payment method'),
  idempotencyKey: z.string().optional().describe('Optional idempotency key for duplicate prevention'),
  description: z.string().optional().describe('Optional payment description'),
});

/**
 * Validation input schema for MCP tool
 */
const ValidatePaymentInputSchema = z.object({
  accountId: z.string().describe('UUID of the account to validate'),
  recipientId: z.string().describe('UUID of the recipient'),
  amount: z.number().describe('Payment amount to validate'),
  paymentMethod: PaymentMethodSchema.describe('Payment method'),
  checkAccount: z.boolean().optional().describe('Check if account exists and has sufficient balance'),
});

/**
 * Handler for mercury_sendPayment tool
 * Sends a payment through Mercury API with proper validation and permission checking
 */
export async function sendPaymentHandler(
  input: any,
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): Promise<ToolResponse> {
  try {
    // Check permissions
    permissions.requirePermission(Operation.SEND_PAYMENT);

    // Validate input
    const validation = validatePaymentInput(input);
    if (!validation.isValid) {
      return {
        content: [
          {
            type: 'text',
            text: `Validation error: ${validation.error}`,
          }
        ],
        isError: true,
      };
    }

    const validatedInput = validation.value!;

    // Send payment through Mercury API
    const result = await mercuryClient.sendPayment({
      accountId: validatedInput.accountId,
      recipientId: validatedInput.recipientId,
      amount: validatedInput.amount,
      paymentMethod: validatedInput.paymentMethod as any,
      idempotencyKey: validatedInput.idempotencyKey,
      description: validatedInput.description,
    });

    // Return success response
    return {
      content: [
        {
          type: 'text',
          text: `Payment sent successfully!\n` +
                `Payment ID: ${result.id}\n` +
                `Status: ${result.status}\n` +
                `Amount: $${validatedInput.amount.toFixed(2)}\n` +
                `Idempotency Key: ${validatedInput.idempotencyKey}`,
        }
      ],
    };

  } catch (error: any) {
    // Handle specific error types
    if (error instanceof InsufficientPermissionsError) {
      return {
        content: [
          {
            type: 'text',
            text: `Insufficient permissions: ${error.message}`,
          }
        ],
        isError: true,
      };
    }

    // Handle Mercury API errors
    return {
      content: [
        {
          type: 'text',
          text: `Failed to send payment: ${error.message}`,
        }
      ],
      isError: true,
    };
  }
}

/**
 * Handler for mercury_validatePayment tool
 * Validates payment parameters without actually sending the payment
 */
export async function validatePaymentHandler(
  input: any,
  mercuryClient: MercuryApiClient,
  _permissions: PermissionsManager
): Promise<ToolResponse> {
  try {
    // Validate basic input
    const validation = validatePaymentInput(input);
    if (!validation.isValid) {
      return {
        content: [
          {
            type: 'text',
            text: `Validation error: ${validation.error}`,
          }
        ],
        isError: true,
      };
    }

    const validatedInput = validation.value!;
    let accountInfo = '';

    // If requested, check account existence and balance
    if (input.checkAccount) {
      try {
        const account = await mercuryClient.getAccount(validatedInput.accountId);
        
        // Check if account is active
        if (account.status !== 'active') {
          return {
            content: [
              {
                type: 'text',
                text: `Account is not active. Status: ${account.status}`,
              }
            ],
            isError: true,
          };
        }

        // Check available balance
        if (account.availableBalance < validatedInput.amount) {
          return {
            content: [
              {
                type: 'text',
                text: `Insufficient balance. Available: $${account.availableBalance.toFixed(2)}, Required: $${validatedInput.amount.toFixed(2)}`,
              }
            ],
            isError: true,
          };
        }

        accountInfo = `\nAccount verified: ${account.name}\n` +
                     `Available balance: $${account.availableBalance.toFixed(2)}`;
      } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to verify account: ${error.message}`,
            }
          ],
          isError: true,
        };
      }
    }

    // Return validation success
    return {
      content: [
        {
          type: 'text',
          text: `Payment parameters are valid!\n` +
                `Amount: $${validatedInput.amount.toFixed(2)}\n` +
                `Payment Method: ${validatedInput.paymentMethod}\n` +
                `Idempotency Key: ${validatedInput.idempotencyKey}` +
                accountInfo,
        }
      ],
    };

  } catch (error: any) {
    return {
      content: [
        {
          type: 'text',
          text: `Validation failed: ${error.message}`,
        }
      ],
      isError: true,
    };
  }
}

/**
 * Register payment tools with the MCP server using the new high-level API
 */
export function registerPaymentTools(
  server: any, // Using 'any' to avoid complex MCP type imports
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): void {
  // Register mercury_sendPayment tool
  server.registerTool(
    'mercury_sendPayment',
    {
      title: 'Send Payment',
      description: 'Send an ACH or electronic payment to a recipient',
      inputSchema: PaymentToolInputSchema.shape,
    },
    async (input: z.infer<typeof PaymentToolInputSchema>) => {
      return sendPaymentHandler(input, mercuryClient, permissions);
    }
  );

  // Register mercury_validatePayment tool
  server.registerTool(
    'mercury_validatePayment',
    {
      title: 'Validate Payment',
      description: 'Validate payment parameters before sending',
      inputSchema: ValidatePaymentInputSchema.shape,
    },
    async (input: z.infer<typeof ValidatePaymentInputSchema>) => {
      return validatePaymentHandler(input, mercuryClient, permissions);
    }
  );
}