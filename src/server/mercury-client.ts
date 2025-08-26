/**
 * Mercury API Client Wrapper
 * Purpose: Unified interface to Mercury API with authentication, error handling, and retry logic
 * This module handles all direct communication with the Mercury Banking API
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import {
  AccountSchema,
  AccountsResponseSchema,
  RecipientSchema,
  RecipientsResponseSchema,
  CardsResponseSchema,
  CreateRecipientRequestSchema,
  validateWithSchema,
  type Account,
  type Card,
  type CreateRecipientRequest,
} from './utils/schemas.js';
import {
  handleMercuryApiError,
  ValidationError,
} from './utils/errors.js';
import { z } from 'zod';

/**
 * Configuration for the Mercury API client
 */
export interface MercuryClientConfig {
  apiToken: string;
  baseUrl?: string;
  timeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
}

/**
 * Mercury API client with built-in error handling and retry logic
 * Provides a clean interface for all Mercury API operations
 */
export class MercuryApiClient {
  private client: AxiosInstance;
  private config: Required<MercuryClientConfig>;

  constructor(config: MercuryClientConfig) {
    // Set defaults for optional config values
    this.config = {
      apiToken: config.apiToken,
      baseUrl: config.baseUrl || 'https://backend.mercury.com/api/v1',
      timeout: config.timeout || 30000,
      retryAttempts: config.retryAttempts || 3,
      retryDelay: config.retryDelay || 1000,
    };

    // Initialize axios client with base configuration
    this.client = axios.create({
      baseURL: this.config.baseUrl,
      timeout: this.config.timeout,
      headers: {
        'Authorization': `Bearer ${this.config.apiToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  /**
   * Sets up request and response interceptors for error handling and logging
   */
  private setupInterceptors(): void {
    // Request interceptor for logging and token refresh
    this.client.interceptors.request.use(
      (config) => {
        // Log request details (in development)
        if (process.env.ENABLE_DEBUG_LOGGING === 'true') {
          console.log(`Mercury API Request: ${config.method?.toUpperCase()} ${config.url}`);
        }
        return config;
      },
      (error) => {
        console.error('Mercury API Request Error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        // Log successful responses (in development)
        if (process.env.ENABLE_DEBUG_LOGGING === 'true') {
          console.log(`Mercury API Response: ${response.status} ${response.config.url}`);
        }
        return response;
      },
      async (error: AxiosError) => {
        // Handle specific error cases
        if (error.response?.status === 401) {
          console.error('Mercury API: Authentication failed - check API token');
        } else if (error.response?.status === 429) {
          console.error('Mercury API: Rate limit exceeded');
        }
        return Promise.reject(error);
      }
    );
  }

  /**
   * Validates the API token by making a test request
   */
  public async validateToken(): Promise<boolean> {
    try {
      await this.client.get('/accounts');
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Generate a unique idempotency key for payment requests
   */
  private generateIdempotencyKey(): string {
    return uuidv4();
  }

  /**
   * Sanitize sensitive data from logs
   */
  private sanitizeForLogging(data: any): any {
    if (!data) return data;
    
    const sensitiveFields = ['accountNumber', 'routingNumber', 'apiToken', 'Authorization'];
    const sanitized = { ...data };
    
    for (const field of sensitiveFields) {
      if (sanitized[field]) {
        sanitized[field] = '***REDACTED***';
      }
    }
    
    // Recursively sanitize nested objects
    for (const key in sanitized) {
      if (typeof sanitized[key] === 'object' && sanitized[key] !== null) {
        sanitized[key] = this.sanitizeForLogging(sanitized[key]);
      }
    }
    
    return sanitized;
  }

  /**
   * Log request/response data (sanitized)
   */
  private logRequest(method: string, url: string, data?: any): void {
    if (process.env.ENABLE_DEBUG_LOGGING === 'true') {
      console.log('Mercury API Request:', {
        method,
        url,
        data: this.sanitizeForLogging(data),
      });
    }
  }

  /**
   * Execute HTTP request with retry logic for transient failures
   */
  private async executeWithRetry<T>(
    requestFn: () => Promise<T>,
    retryCount = 0
  ): Promise<T> {
    try {
      return await requestFn();
    } catch (error: any) {
      const isRetriableError = 
        error.response?.status >= 500 || 
        error.code === 'ECONNRESET' ||
        error.code === 'ETIMEDOUT';
      
      const shouldRetry = isRetriableError && retryCount < this.config.retryAttempts - 1;
      
      if (shouldRetry) {
        // Exponential backoff
        const delay = this.config.retryDelay * Math.pow(2, retryCount);
        await new Promise(resolve => setTimeout(resolve, delay));
        return this.executeWithRetry(requestFn, retryCount + 1);
      }
      
      // If not retrying, handle the error (this will throw)
      return handleMercuryApiError(error);
    }
  }

  /**
   * Get all accounts
   * GET /accounts
   */
  public async getAccounts(): Promise<Account[]> {
    return this.executeWithRetry(async () => {
      this.logRequest('GET', '/accounts');
      const response = await this.client.get('/accounts');
      const validated = validateWithSchema(AccountsResponseSchema, response.data);
      return validated.accounts;
    });
  }

  /**
   * Get treasury account information
   * GET /treasury
   */
  public async getTreasury(): Promise<any> {
    return this.executeWithRetry(async () => {
      this.logRequest('GET', '/treasury');
      const response = await this.client.get('/treasury');
      return response.data;
    });
  }

  /**
   * Get a specific account by ID
   * GET /account/{id}
   */
  public async getAccount(accountId: string): Promise<Account> {
    // Validate UUID format
    const uuidSchema = z.string().uuid('Account ID must be a valid UUID');
    try {
      uuidSchema.parse(accountId);
    } catch (error) {
      throw new ValidationError('accountId', 'Account ID must be a valid UUID');
    }

    return this.executeWithRetry(async () => {
      this.logRequest('GET', `/account/${accountId}`);
      const response = await this.client.get(`/account/${accountId}`);
      return validateWithSchema(AccountSchema, response.data);
    });
  }

  /**
   * Get cards for a specific account
   * GET /account/{id}/cards
   */
  public async getAccountCards(accountId: string): Promise<Card[]> {
    // Validate UUID format
    const uuidSchema = z.string().uuid('Account ID must be a valid UUID');
    try {
      uuidSchema.parse(accountId);
    } catch (error) {
      throw new ValidationError('accountId', 'Account ID must be a valid UUID');
    }

    return this.executeWithRetry(async () => {
      this.logRequest('GET', `/account/${accountId}/cards`);
      const response = await this.client.get(`/account/${accountId}/cards`);
      const validated = validateWithSchema(CardsResponseSchema, response.data);
      return validated.cards;
    });
  }

  /**
   * Get all recipients
   * GET /recipients
   */
  public async getRecipients(): Promise<any[]> {
    return this.executeWithRetry(async () => {
      this.logRequest('GET', '/recipients');
      const response = await this.client.get('/recipients');
      const validated = validateWithSchema(RecipientsResponseSchema, response.data);
      return validated.recipients;
    });
  }

  /**
   * Create a new recipient
   * POST /recipients
   */
  public async createRecipient(recipientData: CreateRecipientRequest): Promise<any> {
    // Validate input data
    try {
      validateWithSchema(CreateRecipientRequestSchema, recipientData);
    } catch (error: any) {
      throw new ValidationError('recipientData', error.message);
    }

    return this.executeWithRetry(async () => {
      this.logRequest('POST', '/recipients', recipientData);
      const response = await this.client.post('/recipients', recipientData);
      return validateWithSchema(RecipientSchema, response.data);
    });
  }

  /**
   * Send a payment (create transaction)
   * POST /account/{id}/transactions
   */
  public async sendPayment(paymentData: {
    accountId: string;
    recipientId: string;
    amount: number;
    paymentMethod: 'ach' | 'electronic' | 'wire' | 'check';
    idempotencyKey?: string;
    description?: string;
    electronicRoutingInfo?: any;
  }): Promise<any> {
    // Validate account ID
    const uuidSchema = z.string().uuid();
    try {
      uuidSchema.parse(paymentData.accountId);
    } catch (error) {
      throw new ValidationError('accountId', 'Account ID must be a valid UUID');
    }

    // Validate recipient ID
    try {
      uuidSchema.parse(paymentData.recipientId);
    } catch (error) {
      throw new ValidationError('recipientId', 'Recipient ID must be a valid UUID');
    }

    // Validate amount
    if (paymentData.amount <= 0) {
      throw new ValidationError('amount', 'Amount must be positive');
    }

    // Validate payment method
    const validPaymentMethods = ['ach', 'electronic', 'wire', 'check'];
    if (!validPaymentMethods.includes(paymentData.paymentMethod)) {
      throw new ValidationError('paymentMethod', 'Invalid payment method');
    }

    const requestBody = {
      recipientId: paymentData.recipientId,
      amount: paymentData.amount,
      paymentMethod: paymentData.paymentMethod,
      idempotencyKey: paymentData.idempotencyKey || this.generateIdempotencyKey(),
      description: paymentData.description,
    };

    return this.executeWithRetry(async () => {
      this.logRequest('POST', `/account/${paymentData.accountId}/transactions`, requestBody);
      const response = await this.client.post(
        `/account/${paymentData.accountId}/transactions`,
        requestBody
      );
      return response.data;
    });
  }
}