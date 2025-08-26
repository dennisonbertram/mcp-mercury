/**
 * Token Manager for Mercury API Authentication
 * Purpose: Secure storage, validation, and permissions detection for Mercury API tokens
 * 
 * This module handles:
 * - Loading tokens from environment variables
 * - Validating tokens against Mercury API
 * - Detecting permission levels (READ_ONLY vs READ_WRITE)
 * - Providing authenticated Mercury client instances
 */

import { MercuryApiClient } from '../mercury-client.js';
import { AuthenticationError, ValidationError } from '../utils/errors.js';

export type PermissionLevel = 'READ_ONLY' | 'READ_WRITE';

/**
 * Manages Mercury API token authentication and permission detection
 */
export class TokenManager {
  private token: string | null = null;
  private permissionLevel: PermissionLevel = 'READ_ONLY';
  private isTokenValidated: boolean = false;
  private mercuryClient: MercuryApiClient | null = null;

  /**
   * Initialize the token manager by loading and validating the token
   * @throws {ValidationError} If token is missing or invalid format
   * @throws {AuthenticationError} If token validation fails with Mercury API
   */
  async initialize(): Promise<void> {
    // Load token from environment
    this.loadTokenFromEnvironment();
    
    // Create Mercury client
    this.createMercuryClient();
    
    // Validate token with Mercury API
    await this.validateTokenWithApi();
    
    // Detect permission level
    await this.detectPermissionLevel();
  }

  /**
   * Load and validate token from environment variable
   * @throws {ValidationError} If token is missing or empty
   */
  private loadTokenFromEnvironment(): void {
    const token = process.env.MERCURY_API_TOKEN;
    
    if (!token) {
      throw new ValidationError('token', 'MERCURY_API_TOKEN environment variable is required');
    }
    
    // Trim whitespace
    const trimmedToken = token.trim();
    
    if (!trimmedToken) {
      throw new ValidationError('token', 'MERCURY_API_TOKEN cannot be empty');
    }
    
    this.token = trimmedToken;
  }

  /**
   * Create Mercury API client instance
   */
  private createMercuryClient(): void {
    if (!this.token) {
      throw new Error('Token must be loaded before creating client');
    }
    
    this.mercuryClient = new MercuryApiClient({
      apiToken: this.token,
      baseUrl: process.env.MERCURY_API_BASE_URL,
    });
  }

  /**
   * Validate token by making a test API call
   * @throws {AuthenticationError} If token is invalid
   */
  private async validateTokenWithApi(): Promise<void> {
    if (!this.mercuryClient) {
      throw new Error('Mercury client must be initialized before validation');
    }
    
    try {
      const isValid = await this.mercuryClient.validateToken();
      
      if (!isValid) {
        throw new AuthenticationError('Invalid Mercury API token');
      }
      
      this.isTokenValidated = true;
    } catch (error: any) {
      // If it's already an AuthenticationError, re-throw it
      if (error instanceof AuthenticationError) {
        throw error;
      }
      
      // Otherwise, wrap it in a more descriptive error
      throw new Error(`Failed to validate Mercury API token: ${error.message}`);
    }
  }

  /**
   * Detect permission level by attempting a write operation
   * Uses a dry-run recipient creation to test write permissions
   */
  private async detectPermissionLevel(): Promise<void> {
    if (!this.mercuryClient) {
      throw new Error('Mercury client must be initialized before permission detection');
    }
    
    // If explicitly set to READ_ONLY mode, skip detection
    if (process.env.MERCURY_TOKEN_MODE === 'READ_ONLY') {
      this.permissionLevel = 'READ_ONLY';
      return;
    }
    
    try {
      // Attempt to create a test recipient with invalid data
      // This should fail with 403 for read-only tokens
      // and fail with validation error for read-write tokens
      await this.mercuryClient.createRecipient({
        name: '__permission_test__',
        paymentMethod: 'electronic',
        emails: ['test@example.com'],
        electronicRoutingInfo: {
          accountNumber: '000000000',
          routingNumber: '000000000',
          electronicAccountType: 'businessChecking',
          bankName: 'Test Bank',
          address: {
            address1: 'Test',
            city: 'Test',
            region: 'CA',
            postalCode: '00000',
            country: 'US',
          },
        },
      });
      
      // If we get here, we have write permissions
      this.permissionLevel = 'READ_WRITE';
    } catch (error: any) {
      // Check if it's a 403 (permission denied)
      if (error.response?.status === 403) {
        this.permissionLevel = 'READ_ONLY';
      } else {
        // For any other error, default to READ_ONLY for safety
        this.permissionLevel = 'READ_ONLY';
        
        // Log the error if debug mode is enabled
        if (process.env.ENABLE_DEBUG_LOGGING === 'true') {
          console.log('Permission detection failed, defaulting to READ_ONLY:', error.message);
        }
      }
    }
  }

  /**
   * Get the loaded token (for internal use only)
   * @returns The Mercury API token
   * @throws {Error} If token is not initialized
   */
  getToken(): string {
    if (!this.token) {
      throw new Error('Token not initialized. Call initialize() first');
    }
    return this.token;
  }

  /**
   * Check if token has been validated
   */
  isValidated(): boolean {
    return this.isTokenValidated;
  }

  /**
   * Get the detected permission level
   */
  getPermissionLevel(): PermissionLevel {
    return this.permissionLevel;
  }

  /**
   * Get the Mercury API client instance
   * @returns Authenticated Mercury client
   * @throws {Error} If client is not initialized
   */
  getMercuryClient(): MercuryApiClient {
    if (!this.mercuryClient) {
      throw new Error('Mercury client not initialized. Call initialize() first');
    }
    return this.mercuryClient;
  }
}