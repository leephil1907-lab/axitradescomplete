import type { Express } from 'express';

/**
 * AxiTrades MCP endpoint (Model Context Protocol, streamable HTTP).
 *
 * Read-only market-data tools for AI assistants: list/search instruments
 * and fetch live quotes. It never touches accounts, orders or balances,
 * so it needs no credentials — it serves the same public market data the
 * website shows. Trading-capable MCP (Axi links it to MT5 accounts) is
 * out of scope until broker-side account linking exists; the Settings
 * copy says so plainly.
 */

export interface McpInstrument {
  symbol: string;
  name?: string;
  category?: string;
}

export interface McpQuote {
  symbol: string;
  bid?: number;
  ask?: number;
  price?: number;
  change?: number;
  changeAvailable?: boolean;
  spread?: number;
  status?: string;
  stale?: boolean;
  updatedAt?: string;
}

export interface McpDataProvider {
  listInstruments: () => McpInstrument[];
  getQuote: (symbol: string) => McpQuote | null;
}

export const MCP_PROTOCOL_VERSION = '2025-03-26';
export const MCP_SERVER_INFO = { name: 'axitrades-mcp', version: '1.0.0' } as const;

const TOOLS = [
  {
    name: 'list_instruments',
    description: 'List every instrument available on AxiTrades, with its symbol, name and asset category.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'search_instruments',
    description: "Search AxiTrades instruments by symbol or name, e.g. 'EUR', 'gold' or 'bitcoin'.",
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Symbol fragment or name fragment to search for.' } },
      required: ['query'],
    },
  },
  {
    name: 'get_quote',
    description: 'Get the latest live quote for one AxiTrades symbol: price, bid, ask, spread and market status. Symbols look like EURUSD, XAUUSD or BTCUSD.',
    inputSchema: {
      type: 'object',
      properties: { symbol: { type: 'string', description: 'Instrument symbol, e.g. EURUSD.' } },
      required: ['symbol'],
    },
  },
];

interface RpcOutcome { status: number; payload: Record<string, unknown> | null; }

function success(id: unknown, result: unknown): RpcOutcome {
  return { status: 200, payload: { jsonrpc: '2.0', id: id ?? null, result } };
}

function failure(id: unknown, code: number, message: string, httpStatus = 200): RpcOutcome {
  return { status: httpStatus, payload: { jsonrpc: '2.0', id: id ?? null, error: { code, message } } };
}

function textResult(text: string, isError = false): unknown {
  return { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) };
}

/**
 * Pure JSON-RPC handler — exported for tests. Returns payload=null for
 * notifications (answered with HTTP 202 and no body, per MCP).
 */
export function handleMcpRpc(body: any, provider: McpDataProvider): RpcOutcome {
  if (!body || typeof body !== 'object' || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return failure(body?.id ?? null, -32600, 'Invalid Request: expected JSON-RPC 2.0 with a method.', 400);
  }
  const id = body.id ?? null;
  const params = (body.params && typeof body.params === 'object') ? body.params : {};
  switch (body.method) {
    case 'initialize':
      return success(id, {
        protocolVersion: typeof params.protocolVersion === 'string' && params.protocolVersion ? params.protocolVersion : MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: MCP_SERVER_INFO,
      });
    case 'notifications/initialized':
      return { status: 202, payload: null };
    case 'ping':
      return success(id, {});
    case 'tools/list':
      return success(id, { tools: TOOLS });
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = (params.arguments && typeof params.arguments === 'object') ? params.arguments : {};
      if (name === 'list_instruments') {
        const instruments = provider.listInstruments();
        return success(id, textResult(JSON.stringify({ count: instruments.length, instruments }, null, 2)));
      }
      if (name === 'search_instruments') {
        const query = String(args.query || '').trim().toUpperCase();
        if (!query) return success(id, textResult('Provide a query to search instruments by symbol or name.', true));
        const matches = provider.listInstruments().filter((instrument) =>
          instrument.symbol.toUpperCase().includes(query) || String(instrument.name || '').toUpperCase().includes(query));
        return success(id, textResult(JSON.stringify({ query, count: matches.length, instruments: matches }, null, 2)));
      }
      if (name === 'get_quote') {
        const symbol = String(args.symbol || '').trim().toUpperCase();
        if (!symbol) return success(id, textResult('Provide a symbol, e.g. EURUSD.', true));
        const quote = provider.getQuote(symbol);
        if (!quote) return success(id, textResult(`Unknown symbol "${symbol}". Use list_instruments or search_instruments to find valid AxiTrades symbols.`, true));
        return success(id, textResult(JSON.stringify({ quote }, null, 2)));
      }
      return success(id, textResult(`Unknown tool "${name}". Available tools: ${TOOLS.map((tool) => tool.name).join(', ')}.`, true));
    }
    default:
      return failure(id, -32601, `Method not found: ${body.method}`);
  }
}

export function registerMcpEndpoint(app: Express, provider: McpDataProvider): void {
  app.post('/api/mcp', (req, res) => {
    try {
      const { status, payload } = handleMcpRpc(req.body, provider);
      if (payload === null) return res.status(status).end();
      return res.status(status).json(payload);
    } catch {
      return res.status(500).json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error' } });
    }
  });
  // Stateless JSON mode: no server-to-client SSE stream is offered.
  app.get('/api/mcp', (_req, res) => {
    res.status(405).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'AxiTrades MCP is stateless: send JSON-RPC requests with POST.' } });
  });
}
