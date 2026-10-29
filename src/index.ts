/* Cloud Function `mcp` (dogslifeapp-web, europe-north1), served at https://dogslifeapp.com/mcp by a Hosting rewrite.
   Stateless Streamable HTTP with JSON responses: a fresh server per POST, no sessions, nothing stored.
   Logs one line per tool call (tool, language, ok) and never the ages or times. */
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { buildServer } from './server';

export const mcp = onRequest({ region: 'europe-north1', maxInstances: 5, memory: '256MiB', timeoutSeconds: 30, invoker: 'public', cors: false }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed: this MCP server is stateless, POST only.' }, id: null });
    return;
  }
  const server = buildServer(e => logger.info('mcp_tool', e));
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => { transport.close(); server.close(); });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (e) {
    logger.error('mcp_error', e);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
  }
});
