import { useCallback, useEffect, useState } from 'react';
import type { TradeOrder } from '../types';

/**
 * Client for the server-side trade engine (`server/tradeControlPlane.ts`).
 *
 * A position can only be created, priced and settled on the server: this hook
 * sends the customer's intent and renders whatever comes back. That keeps fills
 * honest — a modified browser cannot pick its own entry price — and means the
 * balance is always reconciled against the ledger the server wrote.
 */

export type TradingMode = 'live' | 'demo';

export interface OpenOrderRequest {
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  leverage?: number;
  orderType?: 'MARKET' | 'LIMIT' | 'STOP';
  limitPrice?: number;
  stopPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
}

export interface OpenOrderResult {
  ok: boolean;
  message: string;
}

/** Server row → the shape the trading terminal renders. */
export function toOrder(pos: any, quote?: any): TradeOrder {
  const mark = Number(pos?.markPrice ?? quote?.price ?? pos?.openPrice ?? 0);
  const entry = Number(pos?.openPrice || 0);
  return {
    id: String(pos?.id ?? ''),
    symbol: String(pos?.symbol ?? ''),
    type: pos?.side === 'SELL' ? 'SELL' : 'BUY',
    entryPrice: entry,
    openPrice: entry,
    currentPrice: Number.isFinite(mark) && mark > 0 ? mark : entry,
    volume: Number(pos?.volume || 0),
    profit: Number(pos?.unrealizedPnl ?? 0),
    timestamp: pos?.openedAt || new Date().toISOString(),
    sl: pos?.stopLoss ?? undefined,
    tp: pos?.takeProfit ?? undefined,
  };
}

async function readJson(res: Response): Promise<any> {
  try { return await res.json(); } catch { return {}; }
}

export function useTradingEngine(enabled: boolean, mode: TradingMode = 'live') {
  const [positions, setPositions] = useState<any[]>([]);
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const demo = mode === 'demo';

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await fetch(`/api/trades${demo ? '?mode=demo' : ''}`, { credentials: 'include', cache: 'no-store' });
      const data = await readJson(res);
      if (res.status === 401 || res.status === 403) {
        // Not signed in (or trading disabled): fall back to whatever the shell holds.
        setPositions([]);
        setPendingOrders([]);
        setUnavailable(null);
        return;
      }
      if (!res.ok || !data.success) {
        setUnavailable(typeof data.error === 'string' ? data.error : null);
        return;
      }
      setPositions(Array.isArray(data.positions) ? data.positions : []);
      setPendingOrders(Array.isArray(data.pendingOrders) ? data.pendingOrders : []);
      setUnavailable(null);
    } catch {
      /* transient network blip — the next tick retries */
    }
  }, [enabled, demo]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 15000);
    const onFocus = () => { void refresh(); };
    window.addEventListener('axi_session_changed', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('axi_session_changed', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, refresh]);

  const openOrder = useCallback(async (req: OpenOrderRequest): Promise<OpenOrderResult> => {
    const symbol = String(req.symbol || '').toUpperCase();
    if (!symbol) return { ok: false, message: 'Select an instrument before placing an order.' };
    const volume = Number(req.volume);
    if (!(volume > 0)) return { ok: false, message: 'Enter an order volume greater than zero.' };
    const orderType = req.orderType || 'MARKET';
    if (!['MARKET', 'LIMIT', 'STOP'].includes(orderType)) {
      return { ok: false, message: 'Order type must be MARKET, LIMIT or STOP.' };
    }
    const triggerPrice = orderType === 'STOP' ? (req.stopPrice ?? req.limitPrice) : req.limitPrice;
    if (orderType !== 'MARKET' && !(Number(triggerPrice) > 0)) {
      return { ok: false, message: `A ${orderType.toLowerCase()} order needs a ${orderType === 'STOP' ? 'stop' : 'limit'} price.` };
    }

    setBusy(true);
    try {
      const res = await fetch('/api/trades/open', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          side: req.side,
          volume,
          leverage: req.leverage ?? 100,
          orderType,
          limitPrice: orderType === 'LIMIT' ? Number(req.limitPrice) : undefined,
          stopPrice: orderType === 'STOP' ? Number(triggerPrice) : undefined,
          stopLoss: req.stopLoss && req.stopLoss > 0 ? Number(req.stopLoss) : undefined,
          takeProfit: req.takeProfit && req.takeProfit > 0 ? Number(req.takeProfit) : undefined,
          demo,
        }),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) {
        return { ok: false, message: typeof data.error === 'string' ? data.error : 'The order could not be placed. No position was opened.' };
      }
      await refresh();
      window.dispatchEvent(new Event('axi_session_changed'));
      return { ok: true, message: typeof data.message === 'string' ? data.message : `${req.side} ${volume} ${symbol} placed.` };
    } catch {
      return { ok: false, message: 'The order could not be placed. Check your connection — no position was opened.' };
    } finally {
      setBusy(false);
    }
  }, [refresh, demo]);

  const closePosition = useCallback(async (id: string, volume?: number): Promise<OpenOrderResult> => {
    if (!id) return { ok: false, message: 'That position is no longer open.' };
    setBusy(true);
    try {
      const res = await fetch(`/api/trades/${encodeURIComponent(id)}/close`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        // Partial close: settle this many lots now, remainder stays open.
        body: JSON.stringify(volume && volume > 0 ? { volume } : {}),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) {
        return { ok: false, message: typeof data.error === 'string' ? data.error : 'The position could not be closed.' };
      }
      await refresh();
      window.dispatchEvent(new Event('axi_session_changed'));
      const pnl = Number(data.pnl || 0);
      return { ok: true, message: typeof data.message === 'string' && data.message ? data.message : `Position closed. Realised P&L ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}.` };
    } catch {
      return { ok: false, message: 'The position could not be closed. Check your connection.' };
    } finally {
      setBusy(false);
    }
  }, [refresh]);

  const cancelPendingOrder = useCallback(async (id: string): Promise<OpenOrderResult> => {
    if (!id) return { ok: false, message: 'That pending order is no longer available.' };
    setBusy(true);
    try {
      const res = await fetch(`/api/trades/${encodeURIComponent(id)}/cancel`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      });
      const data = await readJson(res);
      if (!res.ok || !data.success) {
        return { ok: false, message: typeof data.error === 'string' ? data.error : 'The pending order could not be cancelled.' };
      }
      await refresh();
      window.dispatchEvent(new Event('axi_session_changed'));
      return { ok: true, message: 'Pending order cancelled.' };
    } catch {
      return { ok: false, message: 'The pending order could not be cancelled. Check your connection.' };
    } finally { setBusy(false); }
  }, [refresh]);

  return { positions, pendingOrders, busy, unavailable, refresh, openOrder, closePosition, cancelPendingOrder };
}
