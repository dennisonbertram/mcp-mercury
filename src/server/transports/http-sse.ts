/**
 * HTTP/SSE Transport Implementation
 * Purpose: Production HTTP server with Server-Sent Events for real-time notifications
 * This transport enables the Mercury MCP server to run as a web service
 */

import express, { Request, Response } from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { Server as HttpServer } from 'http';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createMercuryMcpServer, MercuryServerConfig } from '../mcp-server.js';

/**
 * Check if a request is an initialize request
 */
function isInitializeRequest(body: any): boolean {
  return body?.method === 'initialize';
}

/**
 * Configuration for HTTP server
 */
export interface HttpServerConfig {
  port?: number;
  serverConfig?: MercuryServerConfig;
  corsOptions?: cors.CorsOptions;
  enableDnsProtection?: boolean;
  allowedHosts?: string[];
  allowedOrigins?: string[];
}

/**
 * Extended HTTP server with app reference
 */
interface ExtendedHttpServer extends HttpServer {
  _app?: express.Application;
}

/**
 * Start the Mercury MCP server with HTTP/SSE transport
 * This is the primary method for running the server in production environments
 * 
 * @param port Port to listen on (default: 3000 or MERCURY_HTTP_PORT env var)
 * @param config Optional server configuration
 * @returns HTTP server instance
 */
export async function startHttpServer(
  port?: number,
  config?: HttpServerConfig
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
    origin: '*', // Configure appropriately for production
    exposedHeaders: ['Mcp-Session-Id'],
    allowedHeaders: ['Content-Type', 'mcp-session-id'],
    ...config?.corsOptions
  };
  app.use(cors(corsOptions));
  
  // Map to store active transports by session ID
  const transports: Map<string, StreamableHTTPServerTransport> = new Map();
  
  // Health check endpoint
  app.get('/health', (_req: Request, res: Response) => {
    const server = createMercuryMcpServer(config?.serverConfig);
    res.json({
      status: 'healthy',
      serverName: (server as any).serverInfo?.name || 'mercury-mcp-server',
      version: (server as any).serverInfo?.version || '1.0.0',
      timestamp: new Date().toISOString(),
      activeSessions: transports.size
    });
  });
  
  // Handle POST requests for client-to-server communication
  app.post('/mcp', async (req: Request, res: Response) => {
    try {
      // Check for existing session ID
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      let transport: StreamableHTTPServerTransport;
      
      if (sessionId && transports.has(sessionId)) {
        // Reuse existing transport for this session
        transport = transports.get(sessionId)!;
      } else if (!sessionId && isInitializeRequest(req.body)) {
        // New initialization request - create new session
        const server = createMercuryMcpServer(config?.serverConfig);
        
        // Configure transport with session management
        const transportConfig: any = {
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (newSessionId: string) => {
            // Store the transport by session ID
            transports.set(newSessionId, transport);
          },
          onclose: () => {
            // Clean up when transport closes
            if ((transport as any).sessionId) {
              transports.delete((transport as any).sessionId);
            }
          }
        };
        
        // Apply security settings if configured
        if (config?.enableDnsProtection || process.env.MERCURY_ENABLE_DNS_PROTECTION === 'true') {
          transportConfig.enableDnsRebindingProtection = true;
          transportConfig.allowedHosts = config?.allowedHosts || ['127.0.0.1', 'localhost'];
          transportConfig.allowedOrigins = config?.allowedOrigins || [];
        }
        
        transport = new StreamableHTTPServerTransport(transportConfig);
        
        // Connect server to transport
        await server.connect(transport);
      } else {
        // Invalid request - no session ID for non-initialize request
        res.status(400).json({
          jsonrpc: '2.0',
          error: {
            code: -32000,
            message: 'Bad Request: No valid session ID provided for non-initialize request',
          },
          id: null,
        });
        return;
      }
      
      // Handle the request through the transport
      await transport.handleRequest(req, res, req.body);
      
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
          id: null,
        });
      }
    }
  });
  
  // Reusable handler for GET and DELETE requests
  const handleSessionRequest = async (req: Request, res: Response) => {
    const sessionId = req.headers['mcp-session-id'] as string | undefined;
    
    if (!sessionId || !transports.has(sessionId)) {
      res.status(400).json({
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Bad Request: Invalid or missing session ID',
        },
        id: null,
      });
      return;
    }
    
    const transport = transports.get(sessionId)!;
    
    try {
      await transport.handleRequest(req, res);
    } catch (error) {
      console.error('Error handling session request:', error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal server error',
            data: error instanceof Error ? error.message : 'Unknown error'
          },
          id: null,
        });
      }
    }
  };
  
  // Handle GET requests for server-to-client notifications via SSE
  app.get('/mcp', handleSessionRequest);
  
  // Handle DELETE requests for session termination
  app.delete('/mcp', handleSessionRequest);
  
  // Start the HTTP server
  return new Promise((resolve, reject) => {
    const httpServer = app.listen(serverPort, () => {
      console.log(`Mercury MCP HTTP/SSE server listening on port ${serverPort}`);
      console.log(`Health check available at http://localhost:${serverPort}/health`);
      console.log(`MCP endpoint: http://localhost:${serverPort}/mcp`);
      
      // Store app reference for testing
      (httpServer as ExtendedHttpServer)._app = app;
      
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
 * Create and run an HTTP server with default configuration
 * This is a convenience function for quick server startup
 */
export async function runHttpServer(port?: number): Promise<HttpServer> {
  // Check for required environment variables
  if (!process.env.MERCURY_API_TOKEN) {
    console.error('Error: MERCURY_API_TOKEN environment variable is required');
    console.error('Please set it to your Mercury API token');
    process.exit(1);
  }
  
  console.log('Starting Mercury MCP HTTP/SSE Server...');
  
  try {
    const server = await startHttpServer(port);
    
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