/**
 * Example: Running Mercury MCP Server with Stdio Transport
 * Purpose: Demonstrates how to set up and run the Mercury MCP server for local development
 */

import { createMercuryMcpServer, initializeMercuryServer } from '../src/server/mcp-server.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

/**
 * Example of starting the Mercury MCP server with stdio transport
 * This is how the server would typically be run in development or as a CLI tool
 */
async function runExample(): Promise<void> {
  console.log('='.repeat(60));
  console.log('Mercury MCP Server - Stdio Transport Example');
  console.log('='.repeat(60));
  
  // Check for required environment variables
  if (!process.env.MERCURY_API_TOKEN) {
    console.error('\n❌ Error: MERCURY_API_TOKEN is not set');
    console.error('\nTo run this example:');
    console.error('1. Create a .env file in the project root');
    console.error('2. Add your Mercury API token:');
    console.error('   MERCURY_API_TOKEN=your_token_here\n');
    process.exit(1);
  }
  
  try {
    // Step 1: Create the MCP server instance
    console.log('\n1. Creating Mercury MCP server...');
    const server = createMercuryMcpServer();
    console.log('   ✅ Server created successfully');
    
    // Step 2: Initialize server with Mercury-specific configuration
    console.log('\n2. Initializing Mercury integration...');
    await initializeMercuryServer(server);
    console.log('   ✅ Server initialized');
    
    // Step 3: Create and connect stdio transport
    console.log('\n3. Setting up stdio transport...');
    const transport = new StdioServerTransport();
    
    // Set up event handlers for debugging
    transport.onclose = () => {
      console.log('\n📡 Transport closed');
      process.exit(0);
    };
    
    transport.onerror = (error) => {
      console.error('\n❌ Transport error:', error);
    };
    
    // Connect the server to the transport
    await server.connect(transport);
    console.log('   ✅ Transport connected');
    
    // Server is now running
    console.log('\n' + '='.repeat(60));
    console.log('🚀 Mercury MCP Server is running!');
    console.log('='.repeat(60));
    console.log('\nThe server is now listening for MCP requests on stdio.');
    console.log('You can connect to it using an MCP client that supports stdio transport.');
    console.log('\nPress Ctrl+C to stop the server.\n');
    
    // Keep the process alive
    process.on('SIGINT', () => {
      console.log('\n\nShutting down Mercury MCP Server...');
      transport.close();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('\n❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Run the example
console.log('Starting Mercury MCP Server Example...\n');
runExample().catch((error) => {
  console.error('Unhandled error:', error);
  process.exit(1);
});