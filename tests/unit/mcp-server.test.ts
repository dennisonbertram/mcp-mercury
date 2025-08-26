/**
 * Unit tests for MCP Server initialization and configuration
 * Purpose: Verify that the Mercury MCP server can be created and configured properly
 */

// Mock the MCP SDK module
jest.mock('@modelcontextprotocol/sdk/server/index.js', () => ({
  Server: jest.fn().mockImplementation((serverInfo, capabilities) => {
    return {
      constructor: { name: 'Server' },
      serverInfo,
      capabilities,
    };
  }),
}));

import { createMercuryMcpServer, initializeMercuryServer } from '../../src/server/mcp-server';

describe('Mercury MCP Server', () => {
  describe('Server Creation', () => {
    test('should create a Mercury MCP server instance', () => {
      const server = createMercuryMcpServer();
      
      expect(server).toBeDefined();
      expect(server.constructor.name).toBe('Server');
    });

    test('should have correct server metadata', () => {
      const server = createMercuryMcpServer();
      
      // Access server info through the serverInfo property
      const serverInfo = (server as any).serverInfo;
      
      expect(serverInfo).toBeDefined();
      expect(serverInfo.name).toBe('mercury-mcp-server');
      expect(serverInfo.version).toBe('1.0.0');
    });
  });

  describe('Server Initialization', () => {
    test('should initialize server without errors', async () => {
      const server = createMercuryMcpServer();
      
      await expect(initializeMercuryServer(server)).resolves.not.toThrow();
    });

    test('should log initialization message', async () => {
      const server = createMercuryMcpServer();
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      
      await initializeMercuryServer(server);
      
      expect(consoleSpy).toHaveBeenCalledWith('Initializing Mercury MCP Server...');
      
      consoleSpy.mockRestore();
    });
  });
});