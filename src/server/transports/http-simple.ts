/**
 * Simple HTTP Transport Implementation
 * Purpose: Basic HTTP server implementation for Mercury MCP server
 * This is a simplified implementation that doesn't require StreamableHTTPServerTransport
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import { Server as HttpServer } from 'http';
import { createMercuryMcpServer, MercuryServerConfig } from '../mcp-server.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

/**
 * Configuration for HTTP server
 */
export interface SimpleHttpServerConfig {
  port?: number;
  serverConfig?: MercuryServerConfig;
  corsOptions?: cors.CorsOptions;
}

/**
 * Extended HTTP server with app reference
 */
interface ExtendedHttpServer extends HttpServer {
  _app?: express.Application;
  _mcpServer?: McpServer;
}

/**
 * Start a simple HTTP server for Mercury MCP
 * This is a basic implementation for testing purposes
 * 
 * @param port Port to listen on (default: 3000)
 * @param config Optional server configuration
 * @returns HTTP server instance
 */
export async function startSimpleHttpServer(
  port?: number,
  config?: SimpleHttpServerConfig
): Promise<HttpServer> {
  // Use provided port or environment variable or default
  const serverPort = port || 
                     Number(process.env.MERCURY_HTTP_PORT) || 
                     config?.port || 
                     3000;
  
  // Create Express application
  const app = express();
  app.use(express.json());
  
  // Configure CORS for cross-origin access
  const corsOptions: cors.CorsOptions = config?.corsOptions || {
    origin: '*',
    exposedHeaders: ['X-Session-Id'],
    allowedHeaders: ['Content-Type', 'X-Session-Id'],
    ...config?.corsOptions
  };
  app.use(cors(corsOptions));
  
  // Create the MCP server
  const mcpServer = createMercuryMcpServer(config?.serverConfig);
  
  // Health check endpoint
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      serverName: (mcpServer as any).serverInfo?.name || 'mercury-mcp-server',
      version: (mcpServer as any).serverInfo?.version || '1.0.0',
      timestamp: new Date().toISOString()
    });
  });
  
  // Simple MCP request handler (mock implementation)
  app.post('/mcp', async (req: Request, res: Response) => {
    try {
      // This is a simplified handler for testing
      // In a real implementation, you would process the MCP request properly
      const { method, id } = req.body;
      // params would be used in a full implementation
      
      // Simple response based on method
      let result: any = null;
      
      switch (method) {
        case 'initialize':
          result = {
            protocolVersion: '1.0.0',
            serverInfo: (mcpServer as any).serverInfo
          };
          break;
        case 'tools/list':
          result = { tools: [] };
          break;
        case 'resources/list':
          result = { resources: [] };
          break;
        default:
          res.status(404).json({
            jsonrpc: '2.0',
            error: {
              code: -32601,
              message: `Method not found: ${method}`
            },
            id
          });
          return;
      }
      
      res.json({
        jsonrpc: '2.0',
        result,
        id
      });
      
    } catch (error) {
      console.error('Error handling MCP request:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
            data: error instanceof Error ? error.message : 'Unknown error'
          },
          id: req.body?.id || null
        });
      }
    }
  });
  
  // Start the HTTP server
  return new Promise((resolve, reject) => {
    const httpServer = app.listen(serverPort, () => {
      console.log(`Mercury MCP Simple HTTP server listening on port ${serverPort}`);
      console.log(`Health check available at http://localhost:${serverPort}/health`);
      console.log(`MCP endpoint: http://localhost:${serverPort}/mcp`);
      
      // Store references for testing
      (httpServer as ExtendedHttpServer)._app = app;
      (httpServer as ExtendedHttpServer)._mcpServer = mcpServer;
      
      resolve(httpServer);
    }) as HttpServer;
    
    httpServer.on('error', (error: any) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`Port ${serverPort} is already in use`);
      } else {
        console.error('HTTP server error:', error);
      }
      reject(error);
    });
  });
}

/**
 * Create and run a simple HTTP server with default configuration
 * This is a convenience function for quick server startup
 */
export async function runSimpleHttpServer(port?: number): Promise<HttpServer> {
  // Check for required environment variables
  if (!process.env.MERCURY_API_TOKEN) {
    console.error('Error: MERCURY_API_TOKEN environment variable is required');
    console.error('Please set it to your Mercury API token');
    process.exit(1);
  }
  
  console.log('Starting Mercury MCP Simple HTTP Server...');
  
  try {
    const server = await startSimpleHttpServer(port);
    
    // Set up graceful shutdown
    process.on('SIGINT', () => {
      console.log('\nShutting down Mercury MCP HTTP server...');
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    });
    
    process.on('SIGTERM', () => {
      server.close(() => {
        process.exit(0);
      });
    });
    
    return server;
  } catch (error) {
    console.error('Server startup failed:', error);
    process.exit(1);
  }
}