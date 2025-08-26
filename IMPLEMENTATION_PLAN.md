# Mercury Model Context Protocol Server - Implementation Plan

## Executive Summary
Create a comprehensive MCP server that exposes all Mercury banking API features through standardized MCP interfaces. Support both local (stdio) and HTTP/SSE transports with full authentication, error handling, and security measures.

## 1. Project Architecture & Setup

### 1.1 Directory Structure
```
mcp-mercury/
├── src/
│   ├── server/
│   │   ├── mcp-server.ts           # Main MCP server implementation
│   │   ├── mercury-client.ts       # Mercury API wrapper client
│   │   ├── auth/
│   │   │   ├── token-manager.ts    # Token validation and management
│   │   │   └── permissions.ts      # Permission checking logic
│   │   ├── resources/
│   │   │   ├── accounts.ts         # Account-related resources
│   │   │   ├── recipients.ts       # Recipient resources
│   │   │   └── transactions.ts     # Transaction history resources
│   │   ├── tools/
│   │   │   ├── payments.ts         # Payment creation tools
│   │   │   ├── recipients.ts       # Recipient management tools
│   │   │   └── validation.ts       # Input validation helpers
│   │   ├── transports/
│   │   │   ├── stdio.ts           # Stdio transport setup
│   │   │   └── http-sse.ts        # HTTP/SSE transport setup
│   │   └── utils/
│   │       ├── errors.ts          # Custom error classes
│   │       ├── schemas.ts         # Zod validation schemas
│   │       └── idempotency.ts     # Idempotency key management
├── examples/
│   ├── stdio-client.ts            # Example stdio client
│   └── http-client.ts             # Example HTTP client
├── tests/
│   ├── unit/                      # Unit tests
│   ├── integration/               # Integration tests
│   └── fixtures/                  # Test data
└── docs/
    ├── api-reference.md           # MCP server API documentation
    ├── setup-guide.md             # Setup and configuration guide
    └── examples.md                # Usage examples
```

### 1.2 Dependencies
```json
{
  "dependencies": {
    "@modelcontextprotocol/sdk": "^latest",
    "zod": "^3.22.4",
    "axios": "^1.6.0",
    "express": "^4.18.0",
    "cors": "^2.8.5",
    "dotenv": "^16.3.0",
    "uuid": "^9.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/express": "^4.17.0",
    "@types/uuid": "^9.0.0",
    "typescript": "^5.3.0",
    "jest": "^29.0.0",
    "supertest": "^6.3.0",
    "tsx": "^4.6.0"
  }
}
```

## 2. Core Implementation Steps

### 2.1 Mercury API Client Wrapper (mercury-client.ts)
- **Purpose**: Unified interface to Mercury API with authentication, error handling, and retry logic
- **Features**:
  - Automatic token refresh handling
  - Request/response logging
  - Rate limiting compliance
  - Idempotency key management
  - Custom error types for different failure modes

### 2.2 Authentication System
- **Token Management**: Secure storage and validation of Mercury API tokens
- **Permission Checking**: Dynamic capability exposure based on token permissions
- **Security**: Bearer token validation, scope verification

### 2.3 MCP Resources Implementation

#### 2.3.1 Account Resources
```typescript
// GET /accounts -> mcp://mercury/accounts
server.registerResource(
  "accounts",
  "mercury://accounts",
  "List all Mercury bank accounts",
  async () => getAllAccounts()
);

// GET /account/{id} -> mcp://mercury/account/{id}
server.registerResource(
  "account",
  new ResourceTemplate("mercury://account/{accountId}", { list: undefined }),
  "Get specific account details",
  async (uri, { accountId }) => getAccountDetails(accountId)
);

// GET /account/{id}/cards -> mcp://mercury/account/{id}/cards  
server.registerResource(
  "account-cards",
  new ResourceTemplate("mercury://account/{accountId}/cards", { list: undefined }),
  "Get cards for specific account",
  async (uri, { accountId }) => getAccountCards(accountId)
);
```

#### 2.3.2 Recipient Resources
```typescript
// GET /recipients -> mcp://mercury/recipients
server.registerResource(
  "recipients", 
  "mercury://recipients",
  "List all payment recipients",
  async () => getAllRecipients()
);
```

### 2.4 MCP Tools Implementation

#### 2.4.1 Payment Tools
```typescript
// POST /account/{id}/transactions
server.registerTool(
  "send-payment",
  {
    title: "Send ACH Payment",
    description: "Send an ACH payment to a recipient",
    inputSchema: {
      accountId: z.string().uuid(),
      recipientId: z.string().uuid(), 
      amount: z.number().positive(),
      paymentMethod: z.enum(["ach"]),
      idempotencyKey: z.string().optional(), // Auto-generate if not provided
      description: z.string().optional()
    }
  },
  async ({ accountId, recipientId, amount, paymentMethod, idempotencyKey, description }) => {
    return await sendPayment({
      accountId,
      recipientId, 
      amount,
      paymentMethod,
      idempotencyKey: idempotencyKey || generateIdempotencyKey(),
      description
    });
  }
);
```

#### 2.4.2 Recipient Management Tools
```typescript
// POST /recipients
server.registerTool(
  "create-recipient",
  {
    title: "Create Payment Recipient",
    description: "Create a new payment recipient",
    inputSchema: {
      name: z.string(),
      emails: z.array(z.string().email()),
      paymentMethod: z.enum(["electronic", "ach", "wire"]),
      electronicRoutingInfo: z.object({
        routingNumber: z.string(),
        accountNumber: z.string(),
        electronicAccountType: z.enum(["businessChecking", "personalChecking", "savings"]),
        bankName: z.string(),
        address: z.object({
          address1: z.string(),
          city: z.string(),
          region: z.string(),
          postalCode: z.string(),
          country: z.string()
        })
      }).optional()
    }
  },
  async (params) => await createRecipient(params)
);
```

### 2.5 Transport Layer Implementation

#### 2.5.1 Stdio Transport (stdio.ts)
```typescript
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

export async function startStdioServer() {
  const server = createMercuryMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.log("Mercury MCP server running on stdio");
}
```

#### 2.5.2 HTTP/SSE Transport (http-sse.ts)  
```typescript
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";

export async function startHttpServer(port: number = 3000) {
  const app = express();
  const server = createMercuryMcpServer();
  
  // Session management with transport storage
  const transports = new Map<string, StreamableHTTPServerTransport>();
  
  app.use(cors({
    origin: '*',
    exposedHeaders: ['Mcp-Session-Id'],
    allowedHeaders: ['Content-Type', 'mcp-session-id']
  }));
  
  // Handle MCP requests with session management
  app.post('/mcp', async (req, res) => {
    // Session handling implementation
  });
  
  app.get('/mcp', async (req, res) => {
    // SSE endpoint for notifications
  });
  
  app.listen(port, () => {
    console.log(`Mercury MCP server running on port ${port}`);
  });
}
```

## 3. Security & Error Handling

### 3.1 Authentication & Authorization
- **Token Validation**: Verify Mercury API tokens on startup
- **Permission Checking**: Expose tools based on token capabilities (read-only vs read-write)
- **Secure Storage**: Environment variables for API tokens
- **Token Rotation**: Support for token refresh/rotation

### 3.2 Input Validation
- **Zod Schemas**: Comprehensive validation for all inputs
- **Account ID Validation**: UUID format verification
- **Amount Validation**: Positive numbers, reasonable limits
- **Recipient Validation**: Email format, address completeness

### 3.3 Error Handling Strategy
```typescript
class MercuryApiError extends Error {
  constructor(
    public statusCode: number,
    public mercuryMessage: string,
    public mercuryCode?: string
  ) {
    super(`Mercury API Error: ${mercuryMessage}`);
  }
}

class AuthenticationError extends MercuryApiError {
  constructor(message: string) {
    super(401, message, 'AUTHENTICATION_FAILED');
  }
}

class InsufficientPermissionsError extends MercuryApiError {
  constructor(operation: string) {
    super(403, `Insufficient permissions for operation: ${operation}`, 'INSUFFICIENT_PERMISSIONS');
  }
}
```

### 3.4 Idempotency Management
- **Automatic Generation**: UUID-based idempotency keys for payments
- **Key Storage**: In-memory cache for recent keys
- **Collision Detection**: Prevent duplicate key usage
- **Expiration**: Automatic cleanup of old keys

## 4. Testing Strategy

### 4.1 Unit Tests
- Mercury API client wrapper functions
- Input validation schemas
- Error handling logic
- Idempotency key generation

### 4.2 Integration Tests  
- MCP server startup/shutdown
- Resource and tool registration
- Transport layer functionality
- Authentication flows

### 4.3 Mock Testing
- Mercury API responses (success/error cases)
- Network failure scenarios
- Authentication failure cases
- Rate limiting responses

### 4.4 End-to-End Tests
- Complete payment workflows
- Recipient creation and management
- Multi-transport compatibility
- Session management

## 5. Configuration Management

### 5.1 Environment Variables
```env
MERCURY_API_TOKEN=your_mercury_api_token
MERCURY_API_BASE_URL=https://backend.mercury.com/api/v1
MCP_SERVER_NAME=mercury-mcp-server
MCP_SERVER_VERSION=1.0.0
HTTP_PORT=3000
ENABLE_DEBUG_LOGGING=false
```

### 5.2 Dynamic Configuration
- Runtime capability adjustment based on token permissions
- Configurable rate limiting parameters
- Optional features (e.g., payment notifications)

## 6. Potential Failures & Mitigation

### 6.1 Mercury API Issues
**Failures:**
- Rate limiting (429 responses)
- Authentication failures (401)
- Service unavailability (5xx errors)
- Network timeouts

**Mitigation:**
- Exponential backoff retry logic
- Circuit breaker pattern for API calls  
- Graceful degradation for non-critical features
- Comprehensive error messaging to MCP clients

### 6.2 MCP Transport Issues
**Failures:**
- Stdio pipe breaks
- HTTP connection drops
- Session management failures
- Client disconnections

**Mitigation:**
- Connection health checks
- Session recovery mechanisms
- Graceful error responses
- Transport-agnostic server core

### 6.3 Authentication & Authorization Issues
**Failures:**
- Token expiration
- Insufficient permissions
- Invalid token format
- Mercury API token changes

**Mitigation:**
- Token validation on startup
- Clear permission error messages
- Dynamic capability adjustment
- Secure token storage practices

### 6.4 Data Consistency Issues
**Failures:**
- Duplicate payment requests
- Stale account information
- Concurrent modification conflicts
- Idempotency key collisions

**Mitigation:**  
- Robust idempotency implementation
- Data freshness checks
- Atomic operations where possible
- Clear conflict resolution strategies

## 7. Performance Considerations

### 7.1 Caching Strategy
- Account information caching (5-minute TTL)
- Recipient list caching (10-minute TTL) 
- Card status caching (1-minute TTL)
- Cache invalidation on updates

### 7.2 Resource Management
- Connection pooling for HTTP requests
- Memory management for large datasets
- Streaming responses for large recipient lists
- Request queuing for rate limit compliance

## 8. Monitoring & Observability

### 8.1 Logging
- Structured JSON logging
- Request/response logging (sanitized)
- Error tracking and classification
- Performance metrics

### 8.2 Health Checks
- Mercury API connectivity checks
- MCP server health endpoints
- Transport status monitoring
- Token validity verification

## 9. Documentation & Examples

### 9.1 API Documentation
- Complete MCP resource/tool reference
- Authentication setup guide
- Transport configuration examples
- Error code reference

### 9.2 Usage Examples
- Basic payment workflow
- Recipient management scenarios  
- Multi-account operations
- Error handling patterns

## 10. Deployment Considerations

### 10.1 Local Development
- Environment setup instructions
- Development vs production configurations
- Testing with Mercury sandbox (if available)
- Debug logging configuration

### 10.2 Production Deployment  
- Security hardening guidelines
- Performance optimization settings
- Monitoring and alerting setup
- Backup and recovery procedures

This plan ensures comprehensive coverage of Mercury API functionality through a robust, secure, and well-tested MCP server implementation with support for multiple transport mechanisms.