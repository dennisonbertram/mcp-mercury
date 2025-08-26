/**
 * Main MCP Server Implementation
 * Purpose: Core server that registers and manages all Mercury API resources, tools, and prompts
 * This is the central orchestrator for the Mercury MCP server
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { MercuryApiClient } from './mercury-client.js';
import { PermissionsManager, PermissionLevel } from './auth/permissions.js';
import { CacheManager } from './utils/cache.js';
import { MercuryResourceManager } from './resources/index.js';
import { registerAllTools } from './tools/index.js';

export interface MercuryServerConfig {
  apiToken?: string;
  baseUrl?: string;
  permissionLevel?: PermissionLevel;
}

/**
 * Creates and configures the Mercury MCP server with all resources and tools
 * This server exposes Mercury banking API functionality through the MCP protocol
 */
export function createMercuryMcpServer(config?: MercuryServerConfig): McpServer {
  const server = new McpServer({
    name: 'mercury-mcp-server',
    version: '1.0.0',
  });

  // Initialize with provided config or environment defaults
  const apiToken = config?.apiToken || process.env.MERCURY_API_TOKEN;
  const baseUrl = config?.baseUrl || process.env.MERCURY_API_BASE_URL;
  const permissionLevel = config?.permissionLevel || PermissionLevel.READ_WRITE;

  if (!apiToken) {
    throw new Error('Mercury API token is required. Set MERCURY_API_TOKEN environment variable or provide in config.');
  }

  // Initialize components
  const mercuryClient = new MercuryApiClient({
    apiToken,
    baseUrl
  });

  const permissions = new PermissionsManager(permissionLevel);
  const cache = new CacheManager<any>();

  // Initialize and register resources
  const resourceManager = new MercuryResourceManager(mercuryClient, permissions, cache);
  resourceManager.registerWithServer(server);

  // Register all tools with the server
  registerAllTools(server, mercuryClient, permissions);

  // Store components and metadata for later access (useful for testing)
  (server as any)._mercuryComponents = {
    client: mercuryClient,
    permissions,
    cache,
    resourceManager
  };
  
  // Store server info and capabilities for access
  (server as any).serverInfo = {
    name: 'mercury-mcp-server',
    version: '1.0.0'
  };
  
  (server as any).capabilities = {
    resources: {
      subscribe: false,
      listChanged: true
    },
    tools: {},
    prompts: {}
  };

  return server;
}

/**
 * Initializes the MCP server with Mercury-specific capabilities
 * This includes authentication, resource registration, and tool setup
 */
export async function initializeMercuryServer(server: McpServer): Promise<void> {
  console.log('Initializing Mercury MCP Server...');
  
  if (!server) {
    throw new Error('Server instance is required for initialization');
  }

  // Get Mercury components
  const components = (server as any)._mercuryComponents;
  if (!components) {
    throw new Error('Server was not created with createMercuryMcpServer');
  }

  // Validate token with Mercury API
  const { client } = components;
  
  console.log('Validating Mercury API token...');
  const isValid = await client.validateToken();
  
  if (!isValid) {
    throw new Error('Invalid Mercury API token. Please check your credentials.');
  }

  console.log('Mercury MCP Server initialized successfully');
  console.log(`- Permission level: ${components.permissions.getPermissionDescription()}`);
  console.log('- Resources: Accounts, Recipients, Transactions');
  console.log('- Tools: (To be implemented)');
}