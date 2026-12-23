import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { contractSizeFor, normalizeClientOrderId, positionPnl, swapRateFor, swapAccruedFor, triggeredExit, limitIsFillable, stopIsFillable } from '../../server/tradeControlPlane';

/**
 * These two functions decide what a position is worth when real balances move,
 * so they are pinned here rather than trusted to the UI arithmetic.
 */
describe('trade contract sizing', () => {
  it('uses the instrument contract size the terminal displays', () => {
    expect(contractSizeFor('EURUSD')).toBe(100000);
    expect(contractSizeFor('GBPJPY')).toBe(100000);
    expect(contractSizeFor('XAUUSD')).toBe(100);
    expect(contractSizeFor('BTCUSD')).toBe(1);
    expect(contractSizeFor('ETHUSD')).toBe(1);
    expect(contractSizeFor('US30')).toBe(1);
    expect(contractSizeFor('SPX500')).toBe(1);
  });

  it('is case and whitespace insensitive', () => {
    expect(contractSizeFor(' xauusd ')).toBe(100);
  });
});

describe('trade profit and loss', () => {
  it('pays a long when price rises and costs it when price falls', () => {
    // 1 lot EURUSD, 10 pips in the money.
    expect(positionPnl('BUY', 1.1000, 1.1010, 1, 100000)).toBeCloseTo(100, 5);
    expect(positionPnl('BUY', 1.1000, 1.0990, 1, 100000)).toBeCloseTo(-100, 5);
  });

  it('inverts a short', () => {
    expect(positionPnl('SELL', 1.1000, 1.0990, 1, 100000)).toBeCloseTo(100, 5);
    expect(positionPnl('SELL', 1.1000, 1.1010, 1, 100000)).toBeCloseTo(-100, 5);
  });

  it('scales with volume and gold contract size', () => {
    // 0.5 lots of gold moving $2.
    expect(positionPnl('BUY', 2000, 2002, 0.5, 100)).toBeCloseTo(100, 5);
  });

  it('returns exactly zero at the entry price', () => {
    expect(positionPnl('BUY', 1.2345, 1.2345, 2, 100000)).toBe(0);
  });
});

describe('spot swap accrual', () => {
  it('charges a long FX position and credits the short', () => {
    expect(swapRateFor('EURUSD', 'BUY')).toBeLessThan(0);
    expect(swapRateFor('EURUSD', 'SELL')).toBeGreaterThan(0);
  });

  it('pays carry on crypto longs', () => {
    expect(swapRateFor('BTCUSD', 'BUY')).toBeGreaterThan(0);
  });

  it('accrues nothing before a day has passed in proportion', () => {
    const open = new Date('2026-01-01T00:00:00Z');
    expect(swapAccruedFor('EURUSD', 'BUY', 100000, open, open)).toBe(0);
    const oneDay = swapAccruedFor('EURUSD', 'BUY', 100000, open, new Date('2026-01-02T00:00:00Z'));
    expect(oneDay).toBeCloseTo(-12, 0);
  });
});

describe('stop loss and take profit triggers', () => {
  it('fires a long stop when price falls to it', () => {
    expect(triggeredExit('BUY', 1.09, 1.095, null)).toEqual({ price: 1.095, reason: 'stop_loss' });
  });

  it('fires a long target when price rises to it', () => {
    expect(triggeredExit('BUY', 1.11, null, 1.105)).toEqual({ price: 1.105, reason: 'take_profit' });
  });

  it('mirrors both for a short', () => {
    expect(triggeredExit('SELL', 1.11, 1.105, null)).toEqual({ price: 1.105, reason: 'stop_loss' });
    expect(triggeredExit('SELL', 1.09, null, 1.095)).toEqual({ price: 1.095, reason: 'take_profit' });
  });

  it('does nothing while price sits between the levels', () => {
    expect(triggeredExit('BUY', 1.10, 1.095, 1.105)).toBeNull();
  });

  it('handles a position with no stop or target', () => {
    expect(triggeredExit('BUY', 1.0, null, null)).toBeNull();
  });
});

describe('stop order fillability', () => {
  it('fills a buy stop only after price trades up through the trigger', () => {
    expect(stopIsFillable('BUY', 1.10, 1.09)).toBe(false);
    expect(stopIsFillable('BUY', 1.10, 1.10)).toBe(true);
    expect(stopIsFillable('BUY', 1.10, 1.11)).toBe(true);
  });

  it('mirrors the trigger for a sell stop', () => {
    expect(stopIsFillable('SELL', 1.10, 1.11)).toBe(false);
    expect(stopIsFillable('SELL', 1.10, 1.10)).toBe(true);
    expect(stopIsFillable('SELL', 1.10, 1.09)).toBe(true);
  });
});

describe('limit order fillability', () => {
  it('fills a buy limit only at or below the limit', () => {
    expect(limitIsFillable('BUY', 1.10, 1.10)).toBe(true);
    expect(limitIsFillable('BUY', 1.10, 1.09)).toBe(true);
    expect(limitIsFillable('BUY', 1.10, 1.11)).toBe(false);
  });

  it('fills a sell limit only at or above the limit', () => {
    expect(limitIsFillable('SELL', 1.10, 1.11)).toBe(true);
    expect(limitIsFillable('SELL', 1.10, 1.09)).toBe(false);
  });
});

describe('client order idempotency', () => {
  const root = path.resolve(__dirname, '../..');
  const tradePlane = fs.readFileSync(path.join(root, 'server/tradeControlPlane.ts'), 'utf8');

  it('normalizes caller keys and rejects unusable ones', () => {
    expect(normalizeClientOrderId('order-1234')).toBe('order-1234');
    expect(normalizeClientOrderId(' bot:user:1:BUY:42 ')).toBe('bot:user:1:BUY:42');
    expect(normalizeClientOrderId('abc')).toBeNull();
    expect(normalizeClientOrderId('has space')).toBeNull();
    expect(normalizeClientOrderId('')).toBeNull();
    expect(normalizeClientOrderId(undefined)).toBeNull();
    expect(normalizeClientOrderId(1729)).toBeNull();
    expect(normalizeClientOrderId('y'.repeat(100))?.length).toBe(64);
  });

  it('dedupes a retried key instead of placing a second position', () => {
    expect(tradePlane).toMatch(/const clientOrderId = normalizeClientOrderId\(input\.clientOrderId\)/);
    expect(tradePlane).toMatch(/SELECT \* FROM axi_trade_positions WHERE user_id=\$1 AND client_order_id=\$2/);
    expect(tradePlane).toMatch(/duplicate: true/);
  });

  it('persists the key and source with a unique backstop index', () => {
    expect(tradePlane).toMatch(/ADD COLUMN IF NOT EXISTS client_order_id TEXT/);
    expect(tradePlane).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS axi_trade_client_order_idx ON axi_trade_positions\(user_id, client_order_id\) WHERE client_order_id IS NOT NULL/);
    expect(tradePlane).toMatch(/INSERT INTO axi_trade_positions\([^)]*source,client_order_id\)/);
    expect(tradePlane).toMatch(/ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'terminal'/);
  });
});
