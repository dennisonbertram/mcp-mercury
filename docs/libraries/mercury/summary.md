# Mercury API Comprehensive Analysis

## Overview

The Mercury API enables programmatic access to Mercury banking services, allowing developers to build custom admin tools and automate banking processes. The API covers account management, transaction processing, payment operations, and recipient management.

**Version**: API v1  
**Base URLs**: 
- Primary: `https://backend.mercury.com/api/v1`
- Alternative: `https://api.mercury.com/api/v1`  
**Contact**: api@mercury.com  
**Documentation Updated**: 3 months ago

## 1. Authentication Methods and API Key Usage

### API Token Authentication
- **Method**: Bearer token authentication
- **Header**: `Authorization: Bearer <your_token>`
- **Token Generation**: Available at https://mercury.com/settings/tokens
- **Token Types**:
  - **Read-only tokens**: Sufficient for retrieving account information, transaction history, recipient lists
  - **Read-write tokens**: Required for creating recipients, making payments, and other write operations

### Authentication Example
```bash
curl --request GET \
  --url https://backend.mercury.com/api/v1/accounts \
  --header 'Authorization: Bearer <your_token>' \
  --header 'Accept: application/json' \
  --header 'Content-Type: application/json'
```

## 2. Available Endpoints and Functionality

### Account Management
- **GET /accounts** - Retrieve all bank accounts
- **GET /account/{id}** - Get specific account details
- **GET /account/{id}/cards** - Get cards associated with an account

### Transaction Management
- **POST /account/{id}/transactions** - Create payments/transactions

### Recipient Management
- **GET /recipients** - List all payment recipients
- **POST /recipients** - Create new payment recipient

## 3. Request/Response Formats and Data Structures

### Standard Headers
```
Accept: application/json
Content-Type: application/json
Authorization: Bearer <your_token>
```

### Account Response Schema
```json
{
  "accounts": [
    {
      "accountNumber": "string",
      "availableBalance": "number",
      "createdAt": "date-time (ISO8601 UTC)",
      "currentBalance": "number", 
      "id": "string (36-character UUID)",
      "kind": "string",
      "name": "string",
      "routingNumber": "string",
      "status": "active" | "deleted" | "pending" | "archived",
      "type": "mercury" | "external" | "recipient",
      "canReceiveTransactions": "boolean | null",
      "nickname": "string | null",
      "legalBusinessName": "string"
    }
  ]
}
```

### Recipient Response Schema  
```json
{
  "recipients": [
    {
      "id": "string",
      "name": "string",
      "status": "active",
      "emails": ["string"],
      "defaultPaymentMethod": "ach",
      "dateLastPaid": "date-time | null",
      "checkInfo": "null | object",
      "internationalWireRoutingInfo": "null | object", 
      "domesticWireRoutingInfo": "null | object",
      "electronicRoutingInfo": {
        "address": {
          "country": "string",
          "postalCode": "string", 
          "region": "string",
          "city": "string",
          "address1": "string"
        },
        "electronicAccountType": "businessChecking",
        "bankName": "string",
        "routingNumber": "string",
        "accountNumber": "string"
      }
    }
  ],
  "total": "number"
}
```

### Card Response Schema
```json
{
  "cards": [
    {
      "cardId": "string",
      "createdAt": "date-time",
      "lastFourDigits": "string", 
      "nameOnCard": "string",
      "network": "visa" | "mastercard",
      "status": "active" | "frozen" | "cancelled" | "inactive" | "locked" | "expired",
      "physicalCardStatus": "active" | "inactive" | "locked"
    }
  ]
}
```

### Payment Request Schema
```json
{
  "recipientId": "string (UUID)",
  "amount": "number",
  "paymentMethod": "ach",
  "idempotencyKey": "string (unique for each request)"
}
```

## 4. Rate Limiting and Best Practices

### Best Practices (Inferred from Documentation)
- **Idempotency**: Always use unique `idempotencyKey` for each payment request to prevent duplicate transactions
- **Authentication**: Store API tokens securely and use appropriate token types (read-only vs read-write)
- **Error Handling**: Handle standard HTTP status codes (200, 401, 404)

### Request Configuration Best Practices
- Always include proper headers (`Accept`, `Content-Type`, `Authorization`)
- Use appropriate HTTP methods (GET for retrieval, POST for creation)
- Validate recipient information before making payments

## 5. Error Handling and Status Codes

### Standard HTTP Status Codes
- **200**: Success
- **401**: Unauthorized (invalid or missing API token)
- **404**: Not Found (resource doesn't exist)

### Response Format
All responses follow JSON format with appropriate error messaging for non-200 status codes.

## 6. SDK or Client Library Information

The documentation shows examples in multiple programming languages:
- **cURL**: Command-line examples provided
- **Python**: SDK examples available
- **Ruby**: SDK examples available  
- **Node.js**: SDK examples available
- **PHP**: SDK examples available

## 7. Getting Started Guides and Examples

### Quick Start: Send ACH Payment (7 Steps)
1. **Get Account Information**
   ```bash
   curl --request GET \
     --url https://backend.mercury.com/api/v1/accounts \
     --header 'Authorization: Bearer <apiKey>'
   ```

2. **Get Recipient Information**
   ```bash
   curl --request GET \
     --url https://backend.mercury.com/api/v1/recipients \
     --header 'Authorization: Bearer <apiKey>'
   ```

3. **Send Payment**
   ```bash
   curl --request POST \
     --url https://backend.mercury.com/api/v1/account/{account-id}/transactions \
     --header 'Authorization: Bearer <apiKey>' \
     --data '{
       "recipientId": "recipient-uuid",
       "amount": 0.01,
       "paymentMethod": "ach", 
       "idempotencyKey": "unique-key"
     }'
   ```

### Create New Recipient Example
```bash
curl --request POST \
  --url https://backend.mercury.com/api/v1/recipients \
  --header 'Authorization: Bearer <apiKey>' \
  --data '{
    "emails": ["test@example.com"],
    "name": "Test Recipient",
    "paymentMethod": "electronic",
    "electronicRoutingInfo": {
      "address": {
        "country": "US",
        "postalCode": "94103",
        "region": "CA", 
        "city": "San Francisco",
        "address1": "1335 Folsom"
      },
      "electronicAccountType": "businessChecking",
      "routingNumber": "021000021",
      "accountNumber": "3111152261278"
    }
  }'
```

## Feature Areas Overview

### Core Banking Operations
- **Account Management**: View balances, account details, routing numbers
- **Transaction Processing**: Send ACH payments with idempotency protection
- **Multi-Account Support**: Handle multiple Mercury accounts

### Payment & Recipient Management  
- **Recipient Creation**: Add new payment recipients with full banking details
- **Payment Methods**: Support for ACH, electronic payments
- **Address Validation**: Full address requirements for recipients

### Card Management
- **Card Status Tracking**: Monitor both logical and physical card status
- **Multi-Network Support**: Visa and Mastercard networks supported
- **Security States**: Active, frozen, cancelled, locked states

### Security & Compliance
- **Token-Based Authentication**: Secure API access with read/write permissions
- **Idempotency Protection**: Prevent duplicate transactions
- **Status Validation**: Comprehensive status tracking for all entities

## Implementation Recommendations

1. **Start with Read-Only**: Begin development with read-only tokens to explore account structure
2. **Test with Small Amounts**: Use minimal amounts (like $0.01) for payment testing
3. **Implement Idempotency**: Always generate unique keys for transaction requests
4. **Validate Recipients**: Ensure recipient information is complete before payment attempts
5. **Monitor Status**: Check card and account status before attempting transactions

## Contact and Support

For questions or issues with the Mercury API:
- **Email**: api@mercury.com
- **API Token Management**: https://mercury.com/settings/tokens

The Mercury API provides a comprehensive banking interface suitable for business banking automation, payment processing, and account management applications.