/**
 * Stdio Transport Implementation
 * Purpose: Local development and CLI integration using stdin/stdout communication
 * This transport enables the Mercury MCP server to run as a command-line tool
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMercuryMcpServer, MercuryServerConfig } from '../mcp-server.js';

/**
 * Start the Mercury MCP server with stdio transport
 * This is the primary method for running the server in local development
 * or as a CLI tool integrated with other applications
 * 
 * @param config Optional server configuration
 * @returns Promise that resolves when server is started
 */
export async function startStdioServer(config?: MercuryServerConfig): Promise<void> {
  try {
    // Create the Mercury MCP server instance with configuration
    const server = createMercuryMcpServer(config);
    
    // Validate token and initialize Mercury components
    if ((server as any)._mercuryComponents?.client?.validateToken) {
      const isValid = await (server as any)._mercuryComponents.client.validateToken();
      if (!isValid) {
        throw new Error('Invalid Mercury API token. Please check your credentials.');
      }
    }
    
    // Create stdio transport for local communication
    const transport = new StdioServerTransport();
    
    // Set up event handlers for transport lifecycle
    transport.onclose = () => {
      console.log('Stdio transport closed');
    };
    
    transport.onerror = (error: Error) => {
      console.error('Stdio transport error:', error);
    };
    
    // Connect the server to the transport
    await server.connect(transport);
    
    console.log('Mercury MCP server running on stdio');
    
    // Set up graceful shutdown handlers
    process.on('SIGINT', () => {
      console.log('\nShutting down Mercury MCP server...');
      transport.close();
      process.exit(0);
    });
    
    process.on('SIGTERM', () => {
      transport.close();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('Failed to start stdio server:', error);
    throw error;
  }
}

/**
 * Create and run a stdio server with default configuration
 * This is a convenience function for quick server startup
 */
export async function runStdioServer(): Promise<void> {
  // Check for required environment variables
  if (!process.env.MERCURY_API_TOKEN) {
    console.error('Error: MERCURY_API_TOKEN environment variable is required');
    console.error('Please set it to your Mercury API token');
    process.exit(1);
  }
  
  console.log('Starting Mercury MCP Server on stdio transport...');
  console.log('Press Ctrl+C to stop the server\n');
  
  try {
    await startStdioServer();
  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
}