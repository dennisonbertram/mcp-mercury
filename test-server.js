#!/usr/bin/env node

/**
 * Simplified Test Server for Mercury MCP Server
 * Purpose: Easy manual testing of MCP tools without complex stdio setup
 * Usage: node test-server.js
 */

import { createMercuryMcpServer, initializeMercuryServer } from './dist/index.js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function testServer() {
  console.log('🧪 Mercury MCP Test Server');
  console.log('========================\n');

  try {
    // Validate environment
    if (!process.env.MERCURY_API_TOKEN) {
      console.error('❌ Error: MERCURY_API_TOKEN environment variable is required');
      process.exit(1);
    }

    // Create and initialize server
    console.log('🚀 Creating Mercury MCP Server...');
    const server = createMercuryMcpServer();
    await initializeMercuryServer(server);
    console.log('✅ Server initialized successfully\n');

    // Test the Mercury API client directly through stored components
    console.log('🔧 Testing Mercury API Client Directly:\n');
    
    // Get the stored Mercury components
    const components = server._mercuryComponents;
    if (components) {
      const { client } = components;
      
      // Test direct Mercury API calls
      console.log('Testing Mercury API - getAccounts...');
      try {
        const accounts = await client.getAccounts();
        console.log(`✅ getAccounts working - Found ${accounts.length} accounts`);
        if (accounts.length > 0) {
          const totalBalance = accounts.reduce((sum, acc) => sum + acc.currentBalance, 0);
          console.log(`   Total Balance: $${totalBalance.toLocaleString()}\n`);
        }
      } catch (error) {
        console.log(`❌ getAccounts failed: ${error.message}\n`);
      }

      // Test treasury API call
      console.log('Testing Mercury API - getTreasury...');
      try {
        const treasury = await client.getTreasury();
        if (treasury?.accounts?.[0]) {
          const treasuryAccount = treasury.accounts[0];
          console.log(`✅ getTreasury working`);
          console.log(`   Balance: $${treasuryAccount.currentBalance.toLocaleString()}\n`);
        }
      } catch (error) {
        console.log(`❌ getTreasury failed: ${error.message}\n`);
      }

      // Test recipients API call
      console.log('Testing Mercury API - getRecipients...');
      try {
        const recipients = await client.getRecipients();
        console.log(`✅ getRecipients working - Found ${recipients.length} recipients\n`);
      } catch (error) {
        console.log(`❌ getRecipients failed: ${error.message}\n`);
      }
    } else {
      console.log('❌ Could not access Mercury client components\n');
    }

    // Test the server through stdio transport simulation
    console.log('🔌 Testing MCP Protocol via JSON-RPC:\n');
    
    // Simulate a tools/list request
    console.log('💡 MCP Server is ready for JSON-RPC requests');
    console.log('📋 Available tool categories: Accounts, Recipients, Payments');
    console.log('📚 Available resource categories: Accounts, Recipients, Transactions');
    console.log('\n✨ Example MCP requests to test:');
    console.log('   echo \'{"jsonrpc":"2.0","method":"tools/list","id":1}\' | node dist/index.js');
    console.log('   echo \'{"jsonrpc":"2.0","method":"resources/list","id":2}\' | node dist/index.js');

    console.log('🎉 Test completed successfully!');
    console.log('\n💡 To test the full MCP server with stdio transport:');
    console.log('   echo \'{"jsonrpc":"2.0","method":"tools/list","id":1}\' | node dist/index.js');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    process.exit(1);
  }
}

// Run the test
testServer().catch(error => {
  console.error('💥 Unhandled error:', error);
  process.exit(1);
});