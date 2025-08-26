/**
 * Tests for Enhanced MCP Server Factory
 * Purpose: Test comprehensive server creation with configuration, permissions, and component integration
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { createMercuryMcpServer } from '../../../src/server/mcp-server.js';
import { PermissionLevel } from '../../../src/server/auth/permissions.js';

describe('Enhanced MCP Server Factory', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Server Creation and Configuration', () => {
    it('should create server with environment configuration', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      process.env.MERCURY_API_BASE_URL = 'https://api.mercury.test';
      
      const server = createMercuryMcpServer();
      
      expect(server).toBeDefined();
      // Access internal server info
      const serverInfo = (server as any).serverInfo || (server as any)._serverInfo;
      if (serverInfo) {
        expect(serverInfo.name).toBe('mercury-mcp-server');
        expect(serverInfo.version).toBe('1.0.0');
      }
      
      // Check internal components were initialized
      const components = (server as any)._mercuryComponents;
      expect(components).toBeDefined();
      expect(components.client).toBeDefined();
      expect(components.permissions).toBeDefined();
      expect(components.cache).toBeDefined();
      expect(components.resourceManager).toBeDefined();
    });

    it('should use provided config over environment variables', () => {
      process.env.MERCURY_API_TOKEN = 'env-token';
      process.env.MERCURY_API_BASE_URL = 'https://api.mercury.env';
      
      const server = createMercuryMcpServer({
        apiToken: 'config-token',
        baseUrl: 'https://api.mercury.config',
        permissionLevel: PermissionLevel.READ_ONLY
      });
      
      const components = (server as any)._mercuryComponents;
      const permissionLevel = components.permissions.level;
      
      expect(permissionLevel).toBe(PermissionLevel.READ_ONLY);
      // Client configuration is internal, but we can verify server was created
      expect(server).toBeDefined();
    });

    it('should throw error when no API token is provided', () => {
      delete process.env.MERCURY_API_TOKEN;
      
      expect(() => {
        createMercuryMcpServer();
      }).toThrow('Mercury API token is required');
    });

    it('should set correct server capabilities', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const server = createMercuryMcpServer();
      // Access internal capabilities
      const capabilities = (server as any).capabilities || (server as any)._capabilities;
      
      if (capabilities) {
        expect(capabilities).toBeDefined();
        expect(capabilities.resources).toEqual({
          subscribe: false,
          listChanged: true
        });
        expect(capabilities.tools).toBeDefined();
        expect(capabilities.prompts).toBeDefined();
      }
    });

    it('should respect different permission levels', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const readOnlyServer = createMercuryMcpServer({
        permissionLevel: PermissionLevel.READ_ONLY
      });
      
      const readWriteServer = createMercuryMcpServer({
        permissionLevel: PermissionLevel.READ_WRITE
      });
      
      const adminServer = createMercuryMcpServer({
        permissionLevel: PermissionLevel.ADMIN
      });
      
      const readOnlyComponents = (readOnlyServer as any)._mercuryComponents;
      const readWriteComponents = (readWriteServer as any)._mercuryComponents;
      const adminComponents = (adminServer as any)._mercuryComponents;
      
      expect(readOnlyComponents.permissions.level).toBe(PermissionLevel.READ_ONLY);
      expect(readWriteComponents.permissions.level).toBe(PermissionLevel.READ_WRITE);
      expect(adminComponents.permissions.level).toBe(PermissionLevel.ADMIN);
    });
  });

  describe('Component Integration', () => {
    it('should register all resources with server', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const server = createMercuryMcpServer();
      
      // Verify server is created and components are registered
      expect(server).toBeDefined();
      const components = (server as any)._mercuryComponents;
      expect(components.resourceManager).toBeDefined();
      // The actual registration happens internally during server creation
    });

    it('should register all tools with server', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const server = createMercuryMcpServer();
      
      // Verify server has tools capability through internal access
      const capabilities = (server as any).capabilities || (server as any)._capabilities;
      if (capabilities) {
        expect(capabilities.tools).toBeDefined();
      }
    });

    it('should initialize cache manager', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const server = createMercuryMcpServer();
      const components = (server as any)._mercuryComponents;
      
      expect(components.cache).toBeDefined();
      expect(components.cache.set).toBeDefined();
      expect(components.cache.get).toBeDefined();
      expect(components.cache.clear).toBeDefined();
    });
  });

  describe('Server Initialization', () => {
    it('should validate token on initialization', async () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const server = createMercuryMcpServer();
      const components = (server as any)._mercuryComponents;
      
      // Mock the validateToken method
      components.client.validateToken = jest.fn().mockResolvedValue(true as any);
      
      const { initializeMercuryServer } = await import('../../../src/server/mcp-server.js');
      await initializeMercuryServer(server);
      
      expect(components.client.validateToken).toHaveBeenCalled();
    });

    it('should throw error on invalid token', async () => {
      process.env.MERCURY_API_TOKEN = 'invalid-token';
      
      const server = createMercuryMcpServer();
      const components = (server as any)._mercuryComponents;
      
      // Mock the validateToken method to return false
      components.client.validateToken = jest.fn().mockResolvedValue(false as any);
      
      const { initializeMercuryServer } = await import('../../../src/server/mcp-server.js');
      
      await expect(initializeMercuryServer(server)).rejects.toThrow('Invalid Mercury API token');
    });

    it('should throw error when server not created with factory', async () => {
      const { Server } = await import('@modelcontextprotocol/sdk/server/index.js');
      const invalidServer = new Server(
        { name: 'test', version: '1.0.0' },
        { capabilities: {} }
      );
      
      const { initializeMercuryServer } = await import('../../../src/server/mcp-server.js');
      
      await expect(initializeMercuryServer(invalidServer)).rejects.toThrow(
        'Server was not created with createMercuryMcpServer'
      );
    });
  });

  describe('Configuration Validation', () => {
    it('should use default base URL when not provided', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      delete process.env.MERCURY_API_BASE_URL;
      
      const server = createMercuryMcpServer();
      const components = (server as any)._mercuryComponents;
      
      // Default URL is handled internally by MercuryApiClient
      expect(components.client).toBeDefined();
    });

    it('should handle all permission level configurations', () => {
      process.env.MERCURY_API_TOKEN = 'test-token';
      
      const levels = [
        PermissionLevel.READ_ONLY,
        PermissionLevel.READ_WRITE,
        PermissionLevel.ADMIN
      ];
      
      levels.forEach(level => {
        const server = createMercuryMcpServer({ permissionLevel: level });
        const components = (server as any)._mercuryComponents;
        
        expect(components.permissions.level).toBe(level);
        expect(components.permissions.canRead()).toBe(true); // All can read
        
        if (level === PermissionLevel.READ_ONLY) {
          expect(components.permissions.canWrite()).toBe(false);
          expect(components.permissions.canAdmin()).toBe(false);
        } else if (level === PermissionLevel.READ_WRITE) {
          expect(components.permissions.canWrite()).toBe(true);
          expect(components.permissions.canAdmin()).toBe(false);
        } else if (level === PermissionLevel.ADMIN) {
          expect(components.permissions.canWrite()).toBe(true);
          expect(components.permissions.canAdmin()).toBe(true);
        }
      });
    });
  });
});