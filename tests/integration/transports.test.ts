/**
 * Integration Tests for Transport Layer
 * Purpose: Verify that transports can be started and communicate properly
 */

import { describe, it, expect } from '@jest/globals';
import { startStdioServer } from '../../src/server/transports/stdio.js';
import { startSimpleHttpServer } from '../../src/server/transports/http-simple.js';
import { createMercuryMcpServer } from '../../src/server/mcp-server.js';

describe('Transport Integration Tests', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.MERCURY_API_TOKEN = 'test-integration-token';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('Server Factory Integration', () => {
    it('should create a functional MCP server', () => {
      const server = createMercuryMcpServer();
      
      expect(server).toBeDefined();
      expect((server as any).serverInfo).toEqual({
        name: 'mercury-mcp-server',
        version: '1.0.0'
      });
      
      const components = (server as any)._mercuryComponents;
      expect(components).toBeDefined();
      expect(components.client).toBeDefined();
      expect(components.permissions).toBeDefined();
      expect(components.cache).toBeDefined();
      expect(components.resourceManager).toBeDefined();
    });
  });

  describe('Stdio Transport Integration', () => {
    it('should be able to import and use stdio transport', async () => {
      // This test verifies the module can be imported and the function exists
      expect(startStdioServer).toBeDefined();
      expect(typeof startStdioServer).toBe('function');
      
      // We won't actually start the server in tests as it would block
      // but we verify the function is available
    });
  });

  describe('HTTP Transport Integration', () => {
    it('should start HTTP server and close it', async () => {
      const server = await startSimpleHttpServer(0); // Use port 0 for random port
      
      expect(server).toBeDefined();
      expect(server.listening).toBe(true);
      
      // Get the actual port
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      expect(port).toBeGreaterThan(0);
      
      // Close the server
      await new Promise((resolve) => {
        server.close(resolve);
      });
      
      expect(server.listening).toBe(false);
    });

    it('should handle multiple server instances', async () => {
      const server1 = await startSimpleHttpServer(0);
      const server2 = await startSimpleHttpServer(0);
      
      expect(server1).toBeDefined();
      expect(server2).toBeDefined();
      expect(server1).not.toBe(server2);
      
      // Close both servers
      await Promise.all([
        new Promise((resolve) => server1.close(resolve)),
        new Promise((resolve) => server2.close(resolve))
      ]);
    });
  });

  describe('End-to-End Transport Verification', () => {
    it('should verify all transport modules are properly exported', async () => {
      const transports = await import('../../src/server/transports/index.js');
      
      expect(transports.startStdioServer).toBeDefined();
      expect(transports.runStdioServer).toBeDefined();
      
      expect(typeof transports.startStdioServer).toBe('function');
      expect(typeof transports.runStdioServer).toBe('function');
    });

    it('should verify main index exports transport functions', async () => {
      const main = await import('../../src/index.js');
      
      // Verify transport functions are exported from main index
      expect(main.startStdioServer).toBeDefined();
      expect(main.startSimpleHttpServer).toBeDefined();
      expect(typeof main.startStdioServer).toBe('function');
      expect(typeof main.startSimpleHttpServer).toBe('function');
    });
  });
});