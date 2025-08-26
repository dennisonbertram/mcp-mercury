/**
 * Authentication System Usage Example
 * Purpose: Demonstrates how to use the TokenManager and PermissionsManager
 * 
 * This example shows:
 * - How to initialize the authentication system
 * - How to detect token permissions
 * - How to filter tools and resources based on permissions
 * - How to enforce permission checks
 */

import { TokenManager } from '../src/server/auth/token-manager.js';
import { PermissionsManager, Operation } from '../src/server/auth/permissions.js';

/**
 * Example MCP tools that would be exposed by the server
 */
const MCP_TOOLS = [
  { name: 'mercury_getAccounts', description: 'Get all Mercury accounts' },
  { name: 'mercury_getAccount', description: 'Get specific account details' },
  { name: 'mercury_getRecipients', description: 'List all payment recipients' },
  { name: 'mercury_sendPayment', description: 'Send a payment to a recipient' },
  { name: 'mercury_createRecipient', description: 'Create a new payment recipient' },
];

/**
 * Example MCP resources
 */
const MCP_RESOURCES = [
  { uri: 'mercury://accounts', name: 'All Accounts', mimeType: 'application/json' },
  { uri: 'mercury://recipients', name: 'Recipients List', mimeType: 'application/json' },
  { uri: 'mercury://payments/create', name: 'Payment Creator', mimeType: 'application/json' },
];

async function demonstrateAuthentication() {
  console.log('Mercury MCP Authentication System Demo\n');
  console.log('=' .repeat(50));
  
  try {
    // Step 1: Initialize the Token Manager
    console.log('\n1. Initializing Token Manager...');
    const tokenManager = new TokenManager();
    
    // This will:
    // - Load token from MERCURY_API_TOKEN env variable
    // - Validate the token with Mercury API
    // - Detect permission level (READ_ONLY or READ_WRITE)
    await tokenManager.initialize();
    
    console.log('✅ Token validated successfully');
    console.log(`   Permission Level: ${tokenManager.getPermissionLevel()}`);
    
    // Step 2: Create Permissions Manager
    console.log('\n2. Setting up Permissions Manager...');
    const permissionsManager = new PermissionsManager(
      tokenManager.getPermissionLevel() as any
    );
    
    console.log(`   ${permissionsManager.getPermissionDescription()}`);
    
    // Step 3: Filter MCP Tools based on permissions
    console.log('\n3. Filtering MCP Tools based on permissions...');
    const availableTools = permissionsManager.filterTools(MCP_TOOLS);
    
    console.log(`   Available tools (${availableTools.length}/${MCP_TOOLS.length}):`);
    availableTools.forEach(tool => {
      console.log(`   - ${tool.name}: ${tool.description}`);
    });
    
    // Step 4: Filter Resources
    console.log('\n4. Filtering Resources based on permissions...');
    const availableResources = permissionsManager.filterResources(MCP_RESOURCES);
    
    console.log(`   Available resources (${availableResources.length}/${MCP_RESOURCES.length}):`);
    availableResources.forEach(resource => {
      console.log(`   - ${resource.uri}: ${resource.name}`);
    });
    
    // Step 5: Demonstrate permission checking
    console.log('\n5. Testing permission checks...');
    
    // Test read permission (should always work)
    try {
      permissionsManager.requirePermission(Operation.READ_ACCOUNTS);
      console.log('   ✅ Can read accounts');
    } catch (error: any) {
      console.log(`   ❌ Cannot read accounts: ${error.message}`);
    }
    
    // Test write permission (depends on token type)
    try {
      permissionsManager.requirePermission(Operation.SEND_PAYMENT);
      console.log('   ✅ Can send payments');
    } catch (error: any) {
      console.log(`   ❌ Cannot send payments: ${error.message}`);
    }
    
    // Step 6: Use the Mercury Client
    console.log('\n6. Using Mercury Client...');
    const mercuryClient = tokenManager.getMercuryClient();
    
    try {
      const accounts = await mercuryClient.getAccounts();
      console.log(`   Found ${accounts.length} account(s)`);
      
      if (accounts.length > 0) {
        const firstAccount = accounts[0];
        console.log(`   First account: ${firstAccount.name}`);
        console.log(`   Available balance: $${firstAccount.availableBalance}`);
      }
    } catch (error: any) {
      console.log(`   Error fetching accounts: ${error.message}`);
    }
    
    // Step 7: Demonstrate operation checking
    console.log('\n7. Checking allowed operations...');
    const allowedOps = permissionsManager.getAllowedOperations();
    console.log(`   Total allowed operations: ${allowedOps.length}`);
    
    // Check specific operations
    const operations = [
      { op: Operation.READ_ACCOUNTS, name: 'Read Accounts' },
      { op: Operation.READ_RECIPIENTS, name: 'Read Recipients' },
      { op: Operation.CREATE_RECIPIENT, name: 'Create Recipient' },
      { op: Operation.SEND_PAYMENT, name: 'Send Payment' },
    ];
    
    operations.forEach(({ op, name }) => {
      const allowed = permissionsManager.canPerform(op);
      console.log(`   ${name}: ${allowed ? '✅ Allowed' : '❌ Denied'}`);
    });
    
    console.log('\n' + '=' .repeat(50));
    console.log('Authentication demo completed successfully!\n');
    
  } catch (error: any) {
    console.error('\n❌ Authentication failed:', error.message);
    
    if (error.message.includes('MERCURY_API_TOKEN')) {
      console.log('\n💡 Tip: Make sure to set the MERCURY_API_TOKEN environment variable');
      console.log('   Example: MERCURY_API_TOKEN="your_token_here" npm run example:auth');
    }
    
    process.exit(1);
  }
}

// Run the demo if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  demonstrateAuthentication().catch(console.error);
}

export { demonstrateAuthentication };