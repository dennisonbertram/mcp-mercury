/**
 * Tests for Stdio Transport Implementation
 * Purpose: Test stdio server transport for local development and CLI usage
 */

import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { startStdioServer } from '../../../src/server/transports/stdio.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMercuryMcpServer } from '../../../src/server/mcp-server.js';
import { PermissionLevel } from '../../../src/server/auth/permissions.js';

// Mock the MCP SDK
jest.mock('@modelcontextprotocol/sdk/server/stdio.js');
jest.mock('../../../src/server/mcp-server.js');

describe('Stdio Transport', () => {
  const originalEnv = process.env;
  const originalConsoleLog = console.log;
  const originalConsoleError = console.error;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    process.env.MERCURY_API_TOKEN = 'test-token';
    console.log = jest.fn();
    console.error = jest.fn();
  });

  afterEach(() => {
    process.env = originalEnv;
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
  });

  describe('startStdioServer', () => {
    it('should create and connect stdio server with default config', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined),
        serverInfo: { name: 'mercury-mcp-server', version: '1.0.0' }
      };
      
      const mockTransport = {
        onclose: undefined as any,
        onerror: undefined as any,
        close: jest.fn()
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => mockTransport);
      
      await startStdioServer();
      
      expect(createMercuryMcpServer).toHaveBeenCalledWith(undefined);
      expect(StdioServerTransport).toHaveBeenCalled();
      expect(mockServer.connect).toHaveBeenCalledWith(mockTransport);
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Mercury MCP server running on stdio'));
    });

    it('should create server with provided configuration', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined),
        serverInfo: { name: 'mercury-mcp-server', version: '1.0.0' }
      };
      
      const mockTransport = {};
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => mockTransport);
      
      const config = {
        apiToken: 'custom-token',
        baseUrl: 'https://api.custom.com',
        permissionLevel: PermissionLevel.ADMIN
      };
      
      await startStdioServer(config);
      
      expect(createMercuryMcpServer).toHaveBeenCalledWith(config);
    });

    it('should handle transport errors gracefully', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined)
      };
      
      const mockTransport = {
        onclose: undefined as any,
        onerror: undefined as any
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => mockTransport);
      
      await startStdioServer();
      
      // Trigger error handler
      if (mockTransport.onerror) {
        mockTransport.onerror(new Error('Transport error'));
      }
      
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining('Stdio transport error:'),
        expect.any(Error)
      );
    });

    it('should handle transport close event', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined)
      };
      
      const mockTransport = {
        onclose: undefined as any,
        onerror: undefined as any
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => mockTransport);
      
      await startStdioServer();
      
      // Trigger close handler
      if (mockTransport.onclose) {
        mockTransport.onclose();
      }
      
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining('Stdio transport closed')
      );
    });

    it('should handle server creation errors', async () => {
      (createMercuryMcpServer as jest.Mock).mockImplementation(() => {
        throw new Error('Failed to create server');
      });
      
      await expect(startStdioServer()).rejects.toThrow('Failed to create server');
    });

    it('should handle connection errors', async () => {
      const mockServer = {
        connect: jest.fn().mockRejectedValue(new Error('Connection failed'))
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => ({}));
      
      await expect(startStdioServer()).rejects.toThrow('Connection failed');
    });

    it('should validate Mercury API token before starting', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined),
        _mercuryComponents: {
          client: {
            validateToken: jest.fn().mockResolvedValue(true)
          }
        }
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => ({}));
      
      await startStdioServer();
      
      expect(mockServer._mercuryComponents.client.validateToken).toHaveBeenCalled();
    });

    it('should fail when token validation fails', async () => {
      const mockServer = {
        _mercuryComponents: {
          client: {
            validateToken: jest.fn().mockResolvedValue(false)
          }
        }
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      
      await expect(startStdioServer()).rejects.toThrow('Invalid Mercury API token');
    });
  });

  describe('Process Signal Handling', () => {
    it('should handle SIGINT gracefully', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined)
      };
      
      const mockTransport = {
        close: jest.fn(),
        onclose: undefined as any,
        onerror: undefined as any
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => mockTransport);
      
      const processOnSpy = jest.spyOn(process, 'on');
      const processExitSpy = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      
      await startStdioServer();
      
      // Verify SIGINT handler was registered
      expect(processOnSpy).toHaveBeenCalledWith('SIGINT', expect.any(Function));
      
      // Get the SIGINT handler and trigger it
      const sigintHandler = processOnSpy.mock.calls.find(call => call[0] === 'SIGINT')?.[1] as Function;
      if (sigintHandler) {
        sigintHandler();
      }
      
      expect(mockTransport.close).toHaveBeenCalled();
      expect(console.log).toHaveBeenCalledWith(expect.stringContaining('Shutting down'));
      expect(processExitSpy).toHaveBeenCalledWith(0);
      
      processOnSpy.mockRestore();
      processExitSpy.mockRestore();
    });

    it('should handle SIGTERM gracefully', async () => {
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined)
      };
      
      const mockTransport = {
        close: jest.fn(),
        onclose: undefined as any,
        onerror: undefined as any
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => mockTransport);
      
      const processOnSpy = jest.spyOn(process, 'on');
      const processExitSpy = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
      
      await startStdioServer();
      
      // Verify SIGTERM handler was registered
      expect(processOnSpy).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
      
      // Get the SIGTERM handler and trigger it
      const sigtermHandler = processOnSpy.mock.calls.find(call => call[0] === 'SIGTERM')?.[1] as Function;
      if (sigtermHandler) {
        sigtermHandler();
      }
      
      expect(mockTransport.close).toHaveBeenCalled();
      expect(processExitSpy).toHaveBeenCalledWith(0);
      
      processOnSpy.mockRestore();
      processExitSpy.mockRestore();
    });
  });

  describe('Environment Configuration', () => {
    it('should use environment variables when no config provided', async () => {
      process.env.MERCURY_API_TOKEN = 'env-token';
      process.env.MERCURY_API_BASE_URL = 'https://api.env.com';
      
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined)
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => ({}));
      
      await startStdioServer();
      
      // Server creation should use default (undefined) config,
      // which will then use environment variables
      expect(createMercuryMcpServer).toHaveBeenCalledWith(undefined);
    });

    it('should override environment with provided config', async () => {
      process.env.MERCURY_API_TOKEN = 'env-token';
      
      const config = {
        apiToken: 'config-token',
        permissionLevel: PermissionLevel.READ_ONLY
      };
      
      const mockServer = {
        connect: jest.fn().mockResolvedValue(undefined)
      };
      
      (createMercuryMcpServer as jest.Mock).mockReturnValue(mockServer);
      (StdioServerTransport as jest.Mock).mockImplementation(() => ({}));
      
      await startStdioServer(config);
      
      expect(createMercuryMcpServer).toHaveBeenCalledWith(config);
    });
  });
});