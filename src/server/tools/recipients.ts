/**
 * Recipient Management Tools for Mercury MCP Server
 * Purpose: MCP tool handlers for creating and validating payment recipients
 * Integrates with Mercury API to manage recipient information
 */

import { z } from 'zod';
import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager, Operation } from '../auth/permissions.js';
import { validateRecipientInput } from './validation.js';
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
 * Create recipient input schema for MCP tool
 */
const CreateRecipientInputSchema = z.object({
  name: z.string().describe('Recipient name'),
  emails: z.array(z.string()).describe('Email addresses for the recipient'),
  paymentMethod: PaymentMethodSchema.describe('Default payment method'),
  electronicRoutingInfo: z.object({
    routingNumber: z.string().describe('9-digit routing number'),
    accountNumber: z.string().describe('Bank account number'),
    electronicAccountType: z.enum(['businessChecking', 'personalChecking', 'savings']).describe('Account type'),
    bankName: z.string().describe('Name of the bank'),
    address: z.object({
      address1: z.string().describe('Street address'),
      address2: z.string().optional().describe('Address line 2'),
      city: z.string().describe('City'),
      region: z.string().describe('State/region (2 characters)'),
      postalCode: z.string().describe('ZIP code'),
      country: z.string().optional().describe('Country code (2 characters)'),
    }).describe('Bank address'),
  }).optional().describe('Routing information for electronic/ACH payments'),
});

/**
 * Validate recipient input schema for MCP tool
 */
const ValidateRecipientInputSchema = z.object({
  name: z.string().describe('Recipient name to validate'),
  emails: z.array(z.string()).describe('Email addresses to validate'),
  paymentMethod: PaymentMethodSchema.describe('Payment method to validate'),
  checkDuplicate: z.boolean().optional().describe('Check for duplicate recipients'),
  electronicRoutingInfo: z.object({
    routingNumber: z.string().describe('Routing number to validate'),
    accountNumber: z.string().describe('Account number to validate'),
    electronicAccountType: z.enum(['businessChecking', 'personalChecking', 'savings']).describe('Account type'),
    bankName: z.string().describe('Bank name'),
    address: z.object({
      address1: z.string().describe('Street address'),
      address2: z.string().optional().describe('Address line 2'),
      city: z.string().describe('City'),
      region: z.string().describe('State/region'),
      postalCode: z.string().describe('ZIP code'),
      country: z.string().optional().describe('Country code'),
    }).describe('Bank address'),
  }).optional().describe('Routing information to validate'),
});

/**
 * Handler for mercury_createRecipient tool
 * Creates a new payment recipient in Mercury
 */
export async function createRecipientHandler(
  input: any,
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): Promise<ToolResponse> {
  try {
    // Check permissions
    permissions.requirePermission(Operation.CREATE_RECIPIENT);

    // Validate input
    const validation = validateRecipientInput(input);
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

    // Create recipient through Mercury API
    const result = await mercuryClient.createRecipient({
      name: validatedInput.name,
      emails: validatedInput.emails,
      paymentMethod: validatedInput.paymentMethod as any,
      electronicRoutingInfo: validatedInput.electronicRoutingInfo as any,
    });

    // Return success response
    return {
      content: [
        {
          type: 'text',
          text: `Recipient created successfully!\n` +
                `Recipient ID: ${result.id}\n` +
                `Name: ${result.name}\n` +
                `Status: ${result.status}\n` +
                `Payment Method: ${validatedInput.paymentMethod}\n` +
                `Emails: ${validatedInput.emails.join(', ')}`,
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
          text: `Failed to create recipient: ${error.message}`,
        }
      ],
      isError: true,
    };
  }
}

/**
 * Handler for mercury_validateRecipient tool
 * Validates recipient parameters and checks for duplicates
 */
export async function validateRecipientHandler(
  input: any,
  mercuryClient: MercuryApiClient,
  _permissions: PermissionsManager
): Promise<ToolResponse> {
  try {
    // Validate input
    const validation = validateRecipientInput(input);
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
    let duplicateCheckResult = '';

    // If requested, check for duplicate recipients
    if (input.checkDuplicate) {
      try {
        const existingRecipients = await mercuryClient.getRecipients();
        
        // Check for duplicate by name and account number
        const duplicate = existingRecipients.find((recipient: any) => {
          const sameName = recipient.name === validatedInput.name;
          const sameAccount = validatedInput.electronicRoutingInfo && 
                            recipient.electronicRoutingInfo?.accountNumber === validatedInput.electronicRoutingInfo.accountNumber;
          const sameEmail = validatedInput.emails.some((email: string) => 
                           recipient.emails?.includes(email));
          
          return sameName && (sameAccount || sameEmail);
        });

        if (duplicate) {
          return {
            content: [
              {
                type: 'text',
                text: `Duplicate recipient already exists!\n` +
                      `Name: ${duplicate.name}\n` +
                      `Emails: ${duplicate.emails?.join(', ') || 'N/A'}`,
              }
            ],
            isError: true,
          };
        }

        duplicateCheckResult = '\nDuplicate check: No duplicate recipients found';
      } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to check for duplicates: ${error.message}`,
            }
          ],
          isError: true,
        };
      }
    }

    // Determine payment type description
    const paymentTypeDescription = validatedInput.paymentMethod === 'ach' || validatedInput.paymentMethod === 'electronic'
      ? `\nPayment Type: ${validatedInput.paymentMethod.toUpperCase()} (Electronic transfer)\n` +
        `Bank: ${validatedInput.electronicRoutingInfo?.bankName || 'N/A'}`
      : `\nPayment Type: ${validatedInput.paymentMethod}`;

    // Return validation success
    return {
      content: [
        {
          type: 'text',
          text: `Recipient parameters are valid!\n` +
                `Name: ${validatedInput.name}\n` +
                `Emails: ${validatedInput.emails.join(', ')}` +
                paymentTypeDescription +
                duplicateCheckResult,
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
 * Register recipient tools with the MCP server using the new high-level API
 */
export function registerRecipientTools(
  server: any, // Using 'any' to avoid complex MCP type imports
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): void {
  // Register mercury_createRecipient tool
  server.registerTool(
    'mercury_createRecipient',
    {
      title: 'Create Recipient',
      description: 'Create a new payment recipient in Mercury',
      inputSchema: CreateRecipientInputSchema.shape,
    },
    async (input: z.infer<typeof CreateRecipientInputSchema>) => {
      return createRecipientHandler(input, mercuryClient, permissions);
    }
  );

  // Register mercury_validateRecipient tool
  server.registerTool(
    'mercury_validateRecipient',
    {
      title: 'Validate Recipient',
      description: 'Validate recipient information and check for duplicates',
      inputSchema: ValidateRecipientInputSchema.shape,
    },
    async (input: z.infer<typeof ValidateRecipientInputSchema>) => {
      return validateRecipientHandler(input, mercuryClient, permissions);
    }
  );
}