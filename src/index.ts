/**
 * Main Entry Point for Mercury MCP Server
 * Purpose: Provides the main entry point for running the server with different transport options
 */

import { createMercuryMcpServer, initializeMercuryServer } from './server/mcp-server.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/**
 * Starts the Mercury MCP server with stdio transport
 * This is the default mode for running as a CLI tool
 */
export async function startStdioServer(): Promise<void> {
  try {
    // Validate environment
    if (!process.env.MERCURY_API_TOKEN) {
      console.error('Error: MERCURY_API_TOKEN environment variable is required');
      console.error('Please set it in your .env file or environment');
      process.exit(1);
    }

    console.log('Starting Mercury MCP Server (stdio transport)...');
    
    // Create and initialize server
    const server = createMercuryMcpServer();
    await initializeMercuryServer(server);
    
    // Connect to stdio transport
    const transport = new StdioServerTransport();
    await server.connect(transport);
    
    console.log('Mercury MCP Server is running on stdio transport');
    console.log('Ready to receive MCP requests...');
  } catch (error) {
    console.error('Failed to start Mercury MCP Server:', error);
    process.exit(1);
  }
}

/**
 * Main function - determines which transport to use based on arguments
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Mercury MCP Server - Banking API Integration

Usage:
  npm start               Start with stdio transport (default)
  npm start -- --help     Show this help message

Environment Variables:
  MERCURY_API_TOKEN       Required. Your Mercury API token
  MERCURY_API_BASE_URL    Optional. Mercury API base URL (default: https://backend.mercury.com/api/v1)
  MCP_SERVER_NAME         Optional. Server name (default: mercury-mcp-server)
  MCP_SERVER_VERSION      Optional. Server version (default: 1.0.0)
  NODE_ENV                Optional. Set to 'development' for debug logging

For more information, see the documentation at docs/setup-guide.md
    `);
    process.exit(0);
  }

  // Default to stdio transport
  await startStdioServer();
}

// Run if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Unhandled error:', error);
    process.exit(1);
  });
}

// Export for use as a module
export { createMercuryMcpServer, initializeMercuryServer };
export type { McpServer };

// Export transport implementations
export * from './server/transports/index.js';