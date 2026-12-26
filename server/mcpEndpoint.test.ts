import { describe, it, expect } from 'vitest';
import { handleMcpRpc, MCP_PROTOCOL_VERSION, type McpDataProvider } from './mcpEndpoint';

/**
 * AxiTrades MCP endpoint: the Settings "MCP Management" tab hands users
 * this URL to paste into their AI assistant. These tests pin the JSON-RPC
 * handshake and tools against a fake provider, and pin the honesty rules:
 * read-only tools, unknown symbols/tools fail as tool errors, and no
 * trading capability exists.
 */

const provider: McpDataProvider = {
  listInstruments: () => [
    { symbol: 'EURUSD', name: 'Euro / US Dollar', category: 'Forex' },
    { symbol: 'XAUUSD', name: 'Gold / US Dollar', category: 'Metals' },
    { symbol: 'BTCUSD', name: 'Bitcoin / US Dollar', category: 'Crypto' },
  ],
  getQuote: (symbol) => (symbol === 'EURUSD'
    ? { symbol, bid: 1.085, ask: 1.0852, price: 1.0851, spread: 0.0002, status: 'live', stale: false }
    : null),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rpc = (method: string, params?: any, id: any = 1): any =>
  handleMcpRpc({ jsonrpc: '2.0', id, method, params }, provider);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const textOf = (res: any): string => res.payload.result.content[0].text;

describe('AxiTrades MCP endpoint (read-only market data)', () => {
  it('initializes with the MCP protocol handshake', () => {
    const res = rpc('initialize', { protocolVersion: '2025-06-18' });
    expect(res.status).toBe(200);
    expect(res.payload.result.protocolVersion).toBe('2025-06-18');
    expect(res.payload.result.serverInfo.name).toBe('axitrades-mcp');
    expect(res.payload.result.capabilities.tools).toEqual({});
  });

  it('defaults the protocol version when the client omits it', () => {
    expect(rpc('initialize', {}).payload.result.protocolVersion).toBe(MCP_PROTOCOL_VERSION);
  });

  it('acknowledges notifications/initialized with no payload (202)', () => {
    const res = rpc('notifications/initialized', {}, undefined);
    expect(res.status).toBe(202);
    expect(res.payload).toBeNull();
  });

  it('lists exactly the read-only tools', () => {
    const names = rpc('tools/list').payload.result.tools.map((tool: { name: string }) => tool.name);
    expect(names).toEqual(['list_instruments', 'search_instruments', 'get_quote']);
  });

  it('list_instruments returns the catalogue', () => {
    const parsed = JSON.parse(textOf(rpc('tools/call', { name: 'list_instruments', arguments: {} })));
    expect(parsed.count).toBe(3);
    expect(parsed.instruments[0].symbol).toBe('EURUSD');
  });

  it('search_instruments matches symbol fragments case-insensitively', () => {
    const parsed = JSON.parse(textOf(rpc('tools/call', { name: 'search_instruments', arguments: { query: 'btc' } })));
    expect(parsed.instruments.map((instrument: { symbol: string }) => instrument.symbol)).toEqual(['BTCUSD']);
  });

  it('get_quote returns live bid/ask/spread for a known symbol', () => {
    const parsed = JSON.parse(textOf(rpc('tools/call', { name: 'get_quote', arguments: { symbol: 'EURUSD' } })));
    expect(parsed.quote.bid).toBe(1.085);
    expect(parsed.quote.ask).toBe(1.0852);
    expect(parsed.quote.spread).toBe(0.0002);
  });

  it('get_quote for an unknown symbol is an honest tool error, never invented data', () => {
    const res = rpc('tools/call', { name: 'get_quote', arguments: { symbol: 'NOPE' } });
    expect(res.payload.result.isError).toBe(true);
    expect(textOf(res)).toContain('Unknown symbol');
  });

  it('exposes no trading tool and fails unknown methods/tools cleanly', () => {
    expect(rpc('bogus').payload.error.code).toBe(-32601);
    const res = rpc('tools/call', { name: 'place_trade', arguments: { symbol: 'EURUSD' } });
    expect(res.payload.result.isError).toBe(true);
    expect(textOf(res)).toContain('Unknown tool');
  });

  it('rejects non-JSON-RPC bodies with -32600', () => {
    const res = handleMcpRpc({ hello: 'world' }, provider);
    expect(res.status).toBe(400);
    expect((res.payload as { error: { code: number } }).error.code).toBe(-32600);
  });
});
