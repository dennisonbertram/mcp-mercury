/**
 * Tools Index Module for Mercury MCP Server
 * Purpose: Central registration point for all MCP tools
 * Coordinates tool registration and provides tool discovery
 */

import { MercuryApiClient } from '../mercury-client.js';
import { PermissionsManager } from '../auth/permissions.js';
import { registerPaymentTools } from './payments.js';
import { registerRecipientTools } from './recipients.js';

/**
 * Tool metadata structure
 */
interface ToolMetadata {
  name: string;
  description: string;
  requiresPermission: 'READ_ONLY' | 'READ_WRITE';
}

/**
 * List of all available tools with their metadata
 * This is used for documentation and permission filtering
 */
const AVAILABLE_TOOLS: ToolMetadata[] = [
  {
    name: 'mercury_sendPayment',
    description: 'Send an ACH or electronic payment to a recipient',
    requiresPermission: 'READ_WRITE',
  },
  {
    name: 'mercury_validatePayment',
    description: 'Validate payment parameters before sending',
    requiresPermission: 'READ_ONLY',
  },
  {
    name: 'mercury_createRecipient',
    description: 'Create a new payment recipient in Mercury',
    requiresPermission: 'READ_WRITE',
  },
  {
    name: 'mercury_validateRecipient',
    description: 'Validate recipient information and check for duplicates',
    requiresPermission: 'READ_ONLY',
  },
];

/**
 * Register all Mercury tools with the MCP server
 * This function is called during server initialization
 * 
 * @param server - The MCP server instance
 * @param mercuryClient - The Mercury API client instance
 * @param permissions - The permissions manager instance
 */
export function registerAllTools(
  server: any, // Using 'any' to avoid complex MCP type imports - will be typed as McpServer
  mercuryClient: MercuryApiClient,
  permissions: PermissionsManager
): void {
  console.log('Registering Mercury tools with MCP server...');

  // Register payment tools
  registerPaymentTools(server, mercuryClient, permissions);

  // Register recipient tools
  registerRecipientTools(server, mercuryClient, permissions);

  // Log registered tools count based on permissions
  const availableTools = getToolsList(permissions);
  console.log(`Registered ${availableTools.length} Mercury tools based on permission level: ${permissions.getPermissionLevel()}`);
}

/**
 * Get list of available tools based on permissions
 * Used for documentation and capability discovery
 * 
 * @param permissions - The permissions manager instance
 * @returns Array of tool metadata filtered by permissions
 */
export function getToolsList(permissions: PermissionsManager): ToolMetadata[] {
  if (!permissions.getPermissionLevel()) {
    return [];
  }

  // Filter tools based on permissions
  // Convert to the format expected by filterTools and back
  const toolsForFilter = AVAILABLE_TOOLS.map(tool => ({
    name: tool.name,
    description: tool.description,
  }));
  
  const filteredTools = permissions.filterTools(toolsForFilter);
  
  // Map back to include permission metadata
  return filteredTools.map(filtered => {
    const original = AVAILABLE_TOOLS.find(t => t.name === filtered.name);
    return original!;
  });
}

/**
 * Get tool metadata by name
 * Used for individual tool discovery and documentation
 * 
 * @param name - The tool name
 * @returns Tool metadata or undefined if not found
 */
export function getToolByName(name: string): ToolMetadata | undefined {
  return AVAILABLE_TOOLS.find(tool => tool.name === name);
}

/**
 * Check if a tool requires write permissions
 * Helper function for permission checking
 * 
 * @param toolName - The name of the tool
 * @returns True if the tool requires write permissions
 */
export function requiresWritePermission(toolName: string): boolean {
  const tool = getToolByName(toolName);
  return tool?.requiresPermission === 'READ_WRITE';
}