/**
 * Custom Error Classes for Mercury MCP Server
 * Purpose: Provides structured error handling with specific error types for different failure modes
 * These errors help in providing clear, actionable error messages to MCP clients
 */

/**
 * Base error class for all Mercury API related errors
 */
export class MercuryApiError extends Error {
  constructor(
    public statusCode: number,
    public mercuryMessage: string,
    public mercuryCode?: string
  ) {
    super(`Mercury API Error: ${mercuryMessage}`);
    this.name = 'MercuryApiError';
    Object.setPrototypeOf(this, MercuryApiError.prototype);
  }
}

/**
 * Error thrown when authentication with Mercury API fails
 */
export class AuthenticationError extends MercuryApiError {
  constructor(message: string = 'Authentication failed') {
    super(401, message, 'AUTHENTICATION_FAILED');
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}

/**
 * Error thrown when the API token lacks required permissions
 */
export class InsufficientPermissionsError extends MercuryApiError {
  constructor(operation: string) {
    super(403, `Insufficient permissions for operation: ${operation}`, 'INSUFFICIENT_PERMISSIONS');
    this.name = 'InsufficientPermissionsError';
    Object.setPrototypeOf(this, InsufficientPermissionsError.prototype);
  }
}

/**
 * Error thrown when rate limiting is encountered
 */
export class RateLimitError extends MercuryApiError {
  constructor(public retryAfter?: number) {
    const message = retryAfter 
      ? `Rate limit exceeded. Retry after ${retryAfter} seconds`
      : 'Rate limit exceeded';
    super(429, message, 'RATE_LIMIT_EXCEEDED');
    this.name = 'RateLimitError';
    Object.setPrototypeOf(this, RateLimitError.prototype);
  }
}

/**
 * Error thrown when a requested resource is not found
 */
export class ResourceNotFoundError extends MercuryApiError {
  constructor(resourceType: string, resourceId: string) {
    super(404, `${resourceType} with ID ${resourceId} not found`, 'RESOURCE_NOT_FOUND');
    this.name = 'ResourceNotFoundError';
    Object.setPrototypeOf(this, ResourceNotFoundError.prototype);
  }
}

/**
 * Error thrown when input validation fails
 */
export class ValidationError extends Error {
  constructor(
    public field: string,
    public reason: string
  ) {
    super(`Validation failed for field '${field}': ${reason}`);
    this.name = 'ValidationError';
    Object.setPrototypeOf(this, ValidationError.prototype);
  }
}

/**
 * Error thrown when an idempotency key collision occurs
 */
export class IdempotencyError extends MercuryApiError {
  constructor(key: string) {
    super(409, `Idempotency key collision: ${key}`, 'IDEMPOTENCY_KEY_COLLISION');
    this.name = 'IdempotencyError';
    Object.setPrototypeOf(this, IdempotencyError.prototype);
  }
}

/**
 * Error thrown when Mercury API returns an unexpected response
 */
export class UnexpectedResponseError extends MercuryApiError {
  constructor(message: string) {
    super(500, `Unexpected response from Mercury API: ${message}`, 'UNEXPECTED_RESPONSE');
    this.name = 'UnexpectedResponseError';
    Object.setPrototypeOf(this, UnexpectedResponseError.prototype);
  }
}

/**
 * Utility function to convert axios errors to our custom error types
 */
export function handleMercuryApiError(error: any): never {
  if (error.response) {
    const status = error.response.status;
    const data = error.response.data;
    
    switch (status) {
      case 401:
        throw new AuthenticationError(data?.message || 'Invalid API token');
      case 403:
        throw new InsufficientPermissionsError(data?.operation || 'unknown');
      case 404:
        throw new ResourceNotFoundError(
          data?.resourceType || 'Resource',
          data?.resourceId || 'unknown'
        );
      case 429:
        throw new RateLimitError(error.response.headers['retry-after']);
      default:
        throw new MercuryApiError(
          status,
          data?.message || error.message,
          data?.code
        );
    }
  } else if (error.request) {
    // Request was made but no response received
    throw new MercuryApiError(
      0,
      'No response from Mercury API - network error or timeout',
      'NETWORK_ERROR'
    );
  } else {
    // Something else happened
    throw new MercuryApiError(
      0,
      error.message || 'Unknown error occurred',
      'UNKNOWN_ERROR'
    );
  }
}