# Mercury MCP Server - Authentication System

## Overview

The Mercury MCP Server uses a robust authentication system that securely manages API tokens and dynamically adjusts capabilities based on token permissions. The system ensures that sensitive operations are protected and only available when appropriate permissions are granted.

## Key Components

### 1. Token Manager (`src/server/auth/token-manager.ts`)

The Token Manager handles:
- **Secure token storage**: Loads tokens from environment variables
- **Token validation**: Validates tokens against the Mercury API
- **Permission detection**: Automatically detects if a token has read-only or read-write permissions
- **Client management**: Provides authenticated Mercury API client instances

### 2. Permissions Manager (`src/server/auth/permissions.ts`)

The Permissions Manager provides:
- **Operation authorization**: Checks if specific operations are allowed
- **Dynamic capability exposure**: Filters MCP tools and resources based on permissions
- **Permission enforcement**: Throws errors when attempting unauthorized operations
- **Clear permission descriptions**: Human-readable descriptions of current access levels

## Configuration

### Environment Variables

```bash
# Required: Your Mercury API token
MERCURY_API_TOKEN=your_mercury_api_token_here

# Optional: Force token mode (skips automatic detection)
# Values: READ_ONLY | READ_WRITE (defaults to auto-detection)
MERCURY_TOKEN_MODE=READ_ONLY

# Optional: Custom Mercury API base URL (defaults to https://backend.mercury.com/api/v1)
MERCURY_API_BASE_URL=https://custom.mercury.com/api/v1

# Optional: Enable debug logging
ENABLE_DEBUG_LOGGING=true

# Optional: Strict permissions mode (fail closed on unknown operations)
MERCURY_PERMISSIONS_STRICT=true
```

## Permission Levels

### READ_ONLY
- Can view all account information
- Can list recipients and transactions
- Can retrieve card information
- Cannot create recipients or send payments
- Cannot modify any data

### READ_WRITE
- All READ_ONLY permissions
- Can create new recipients
- Can send payments
- Can update recipient information
- Full access to all Mercury API features

## Usage Example

```typescript
import { TokenManager } from './auth/token-manager.js';
import { PermissionsManager, Operation } from './auth/permissions.js';

// Initialize authentication
const tokenManager = new TokenManager();
await tokenManager.initialize();

// Create permissions manager
const permissions = new PermissionsManager(
  tokenManager.getPermissionLevel()
);

// Check if an operation is allowed
if (permissions.canPerform(Operation.SEND_PAYMENT)) {
  // Send payment...
} else {
  console.log('Payment operations not available with current token');
}

// Filter MCP tools based on permissions
const allTools = [...]; // Your MCP tools
const availableTools = permissions.filterTools(allTools);

// Get authenticated Mercury client
const client = tokenManager.getMercuryClient();
const accounts = await client.getAccounts();
```

## How Permission Detection Works

1. **Token Validation**: The system first validates the token by making a test API call
2. **Permission Probing**: If not explicitly set to READ_ONLY mode, the system attempts to create a test recipient with invalid data
3. **Response Analysis**:
   - If the creation fails with 403 (Forbidden), the token is READ_ONLY
   - If the creation fails with validation errors, the token has READ_WRITE permissions
   - Any unexpected errors default to READ_ONLY for safety

## Security Features

### Token Protection
- Tokens are never logged or exposed in error messages
- Tokens are loaded from environment variables only
- No hardcoding of sensitive information

### Fail-Safe Defaults
- Unknown operations default to denied unless in READ_WRITE mode
- Network errors during permission detection default to READ_ONLY
- Unexpected errors always fail closed (most restrictive permissions)

### Operation Mapping
The system maintains explicit mappings between:
- MCP tool names and required operations
- Resource URIs and required operations
- Operations and minimum permission levels

## MCP Integration

### Tool Filtering
Tools are automatically filtered based on the token's permissions:

```typescript
// Tools requiring READ permissions only
'mercury_getAccounts' → Operation.READ_ACCOUNTS
'mercury_getRecipients' → Operation.READ_RECIPIENTS

// Tools requiring WRITE permissions
'mercury_sendPayment' → Operation.SEND_PAYMENT
'mercury_createRecipient' → Operation.CREATE_RECIPIENT
```

### Resource Filtering
Resources are similarly filtered:

```typescript
// Read-only resources
'mercury://accounts' → Operation.READ_ACCOUNTS
'mercury://recipients' → Operation.READ_RECIPIENTS

// Write resources
'mercury://payments/create' → Operation.SEND_PAYMENT
'mercury://recipients/create' → Operation.CREATE_RECIPIENT
```

## Error Handling

### Authentication Errors
- **Missing Token**: `ValidationError` - MERCURY_API_TOKEN environment variable required
- **Invalid Token**: `AuthenticationError` - Token validation failed with Mercury API
- **Network Issues**: Descriptive error with original cause

### Permission Errors
- **Insufficient Permissions**: `InsufficientPermissionsError` - Operation requires higher permissions
- **Unknown Operation**: Handled based on strict mode setting

## Testing

The authentication system includes comprehensive test coverage:

### Unit Tests
- Token loading and validation
- Permission checking logic
- Tool and resource filtering
- Error handling scenarios

### Integration Tests
- Full authentication flow
- Permission enforcement in operations
- Environment configuration
- Error propagation

Run tests with:
```bash
npm test tests/unit/auth/
npm test tests/integration/auth-integration.test.ts
```

## Running the Example

An interactive example demonstrating the authentication system:

```bash
# Set your Mercury API token
export MERCURY_API_TOKEN="your_token_here"

# Run the authentication example
npm run example:auth
```

This will:
1. Initialize and validate your token
2. Detect permission levels
3. Show available tools and resources
4. Demonstrate permission checking
5. Make sample API calls

## Best Practices

1. **Always use environment variables** for tokens
2. **Never commit tokens** to version control
3. **Test with read-only tokens first** during development
4. **Handle permission errors gracefully** in your application
5. **Log permission levels** for debugging (but never log tokens)
6. **Use the most restrictive permissions** needed for your use case

## Troubleshooting

### Token not loading
- Verify `MERCURY_API_TOKEN` environment variable is set
- Check for extra whitespace in the token
- Ensure the token hasn't expired

### Permission detection failing
- Set `MERCURY_TOKEN_MODE=READ_ONLY` to skip auto-detection
- Check network connectivity to Mercury API
- Verify token has expected permissions in Mercury dashboard

### Unexpected permission level
- Enable debug logging with `ENABLE_DEBUG_LOGGING=true`
- Check Mercury API response codes
- Verify token permissions at https://mercury.com/settings/tokens

## API Reference

### TokenManager

```typescript
class TokenManager {
  async initialize(): Promise<void>
  getToken(): string
  isValidated(): boolean
  getPermissionLevel(): PermissionLevel
  getMercuryClient(): MercuryApiClient
}
```

### PermissionsManager

```typescript
class PermissionsManager {
  constructor(permissionLevel: PermissionLevel)
  canPerform(operation: Operation): boolean
  requirePermission(operation: Operation): void
  filterTools(tools: Tool[]): Tool[]
  filterResources(resources: Resource[]): Resource[]
  getPermissionLevel(): PermissionLevel
  getPermissionDescription(): string
  getAllowedOperations(): Operation[]
}
```

## Future Enhancements

Potential improvements for the authentication system:
- Token refresh/rotation support
- Multiple token support for different permission contexts
- Caching of permission detection results
- Rate limit awareness and backoff strategies
- Audit logging for permission checks
- Role-based access control (RBAC) extensions