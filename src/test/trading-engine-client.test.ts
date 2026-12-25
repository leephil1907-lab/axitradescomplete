import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { toOrder, useTradingEngine } from '../hooks/useTradingEngine';

/**
 * The dashboard's order ticket used to toast "trading is unavailable" and return
 * false, while the server engine behind /api/trades/open was fully built and
 * already used by MarketsView. These tests pin the client so the ticket always
 * goes to the engine and never invents a fill of its own.
 */

function mockFetch(handler: (url: string, init?: RequestInit) => { status: number; body: any }) {
  return vi.fn(async (url: any, init?: any) => {
    const { status, body } = handler(String(url), init);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as any;
  });
}

describe('trading engine client', () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('posts the order to /api/trades/open with credentials and the server-shaped body', async () => {
    const calls: any[] = [];
    globalThis.fetch = mockFetch((url, init) => {
      calls.push({ url, init });
      if (url === '/api/trades/open') {
        return { status: 201, body: { success: true, message: 'BUY 0.10 EURUSD opened.', position: { id: 'p1' } } };
      }
      return { status: 200, body: { success: true, positions: [] } };
    }) as any;

    // Exercise the same request the ticket builds by mounting the hook manually.
    const { openOrder } = await mountHook();
    const result = await (openOrder as any)({
      symbol: 'EURUSD',
      side: 'BUY',
      volume: 0.1,
      leverage: 100,
      orderType: 'MARKET',
      stopLoss: 1.07,
      takeProfit: 1.09,
    });

    expect(result.ok).toBe(true);
    expect(result.message).toContain('EURUSD');

    const post = calls.find((c) => c.url === '/api/trades/open');
    expect(post).toBeTruthy();
    expect(post.init.credentials).toBe('include');
    expect(post.init.method).toBe('POST');
    const payload = JSON.parse(String(post.init.body));
    expect(payload).toMatchObject({
      symbol: 'EURUSD',
      side: 'BUY',
      volume: 0.1,
      leverage: 100,
      orderType: 'MARKET',
      stopLoss: 1.07,
      takeProfit: 1.09,
    });
  });

  it('surfaces the server error and opens nothing when the engine rejects', async () => {
    globalThis.fetch = mockFetch((url) => {
      if (url === '/api/trades/open') return { status: 409, body: { success: false, error: 'No live price for EURUSD.' } };
      return { status: 200, body: { success: true, positions: [] } };
    }) as any;

    const { openOrder } = await mountHook();
    const result = await (openOrder as any)({ symbol: 'EURUSD', side: 'SELL', volume: 0.1 });
    expect(result.ok).toBe(false);
    expect(result.message).toContain('No live price');
  });

  it('rejects a zero volume locally so no pointless request is sent', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as any;
    const { openOrder } = await mountHook();
    const result = await (openOrder as any)({ symbol: 'EURUSD', side: 'BUY', volume: 0 });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/volume/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('requires a limit price for a LIMIT order', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as any;
    const { openOrder } = await mountHook();
    const result = await (openOrder as any)({ symbol: 'XAUUSD', side: 'BUY', volume: 0.1, orderType: 'LIMIT' });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/limit price/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends STOP with a stop price instead of degrading to a market order', async () => {
    const calls: any[] = [];
    globalThis.fetch = mockFetch((url, init) => {
      calls.push({ url, init });
      if (url === '/api/trades/open') return { status: 201, body: { success: true, message: 'Stop working.', position: { id: 'p-stop' } } };
      return { status: 200, body: { success: true, positions: [], pendingOrders: [] } };
    }) as any;

    const { openOrder } = await mountHook();
    const result = await (openOrder as any)({
      symbol: 'EURUSD', side: 'BUY', volume: 0.1, orderType: 'STOP', stopPrice: 1.12,
    });
    expect(result.ok).toBe(true);
    const post = calls.find((call) => call.url === '/api/trades/open');
    const payload = JSON.parse(String(post.init.body));
    expect(payload).toMatchObject({ orderType: 'STOP', stopPrice: 1.12 });
    expect(payload.limitPrice).toBeUndefined();
  });

  it('cancels a working order through the authenticated server route', async () => {
    const calls: any[] = [];
    globalThis.fetch = mockFetch((url, init) => {
      calls.push({ url, init });
      if (url.endsWith('/cancel')) return { status: 200, body: { success: true } };
      return { status: 200, body: { success: true, positions: [], pendingOrders: [] } };
    }) as any;
    const { cancelPendingOrder } = await mountHook();
    const result = await (cancelPendingOrder as any)('pending-1');
    expect(result.ok).toBe(true);
    expect(calls.some((call) => call.url === '/api/trades/pending-1/cancel' && call.init.method === 'POST')).toBe(true);
  });

  it('closes through /api/trades/:id/close and reports the realised P&L', async () => {
    const calls: any[] = [];
    globalThis.fetch = mockFetch((url, init) => {
      calls.push({ url, init });
      if (url.includes('/close')) return { status: 200, body: { success: true, pnl: 42.5 } };
      return { status: 200, body: { success: true, positions: [] } };
    }) as any;

    const { closePosition } = await mountHook();
    const result = await (closePosition as any)('pos-123');
    expect(result.ok).toBe(true);
    expect(result.message).toContain('42.50');
    expect(calls.some((c) => c.url === '/api/trades/pos-123/close')).toBe(true);
  });

  it('partially closes through /close with a volume and reports the server message', async () => {
    const calls: any[] = [];
    globalThis.fetch = mockFetch((url, init) => {
      calls.push({ url, init });
      if (url.includes('/close')) return { status: 200, body: { success: true, partial: true, pnl: -12.5, message: 'Partially closed 0.05 of 0.10 lots. Realised P&L -12.50. 0.05 lots remains open.' } };
      return { status: 200, body: { success: true, positions: [] } };
    }) as any;

    const { closePosition } = await mountHook();
    const result = await (closePosition as any)('pos-9', 0.05);
    expect(result.ok).toBe(true);
    expect(result.message).toContain('Partially closed');
    const call = calls.find((c) => c.url === '/api/trades/pos-9/close');
    expect(call).toBeTruthy();
    expect(JSON.parse(call.init.body)).toEqual({ volume: 0.05 });
  });

  it('maps a server row onto the terminal position shape', () => {
    const order = toOrder(
      { id: 'p1', symbol: 'EURUSD', side: 'SELL', volume: 0.5, openPrice: 1.08, markPrice: 1.07, unrealizedPnl: 500, openedAt: '2026-01-01T00:00:00Z' },
      { price: 1.07 },
    );
    expect(order).toMatchObject({ id: 'p1', symbol: 'EURUSD', type: 'SELL', volume: 0.5, entryPrice: 1.08, currentPrice: 1.07, profit: 500 });
  });
});

/** Mounts the real hook so these tests exercise the implementation, not a copy. */
async function mountHook() {
  const { result } = renderHook(() => useTradingEngine(false));
  return result.current as any;
}
