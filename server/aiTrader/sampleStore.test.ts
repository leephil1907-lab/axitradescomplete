import { describe, expect, it } from 'vitest';
import { createAiTraderSampleStore } from './sampleStore';

describe('AI Trader sample store', () => {
  it('records only real positive prints, in order', () => {
    const store = createAiTraderSampleStore();
    expect(store.observe('EURUSD', 1.085, 1000)).toBe(true);
    expect(store.observe('EURUSD', 0, 2000)).toBe(false);
    expect(store.observe('EURUSD', -1, 3000)).toBe(false);
    expect(store.observe('EURUSD', Number.NaN, 4000)).toBe(false);
    expect(store.observe('', 1.09, 5000)).toBe(false);
    expect(store.observe('EURUSD', 1.086, 6000)).toBe(true);
    expect(store.samplesFor('eurusd', { nowMs: 6000 })).toEqual([
      { ts: 1000, price: 1.085 },
      { ts: 6000, price: 1.086 },
    ]);
  });

  it('skips unchanged prices and out-of-order prints, updates timestamp collisions', () => {
    const store = createAiTraderSampleStore();
    store.observe('BTCUSD', 67000, 1000);
    // Same price, later tick: no new information.
    expect(store.observe('BTCUSD', 67000, 2000)).toBe(false);
    // Collision with the last timestamp updates in place.
    expect(store.observe('BTCUSD', 67100, 1000)).toBe(true);
    expect(store.latest('BTCUSD')).toEqual({ ts: 1000, price: 67100 });
    // Older than the last sample: refused.
    expect(store.observe('BTCUSD', 67200, 500)).toBe(false);
    expect(store.samplesFor('BTCUSD', { nowMs: 2000 })).toHaveLength(1);
  });

  it('trims by window and by per-symbol cap', () => {
    const store = createAiTraderSampleStore({ windowMs: 60_000, maxSamplesPerSymbol: 5 });
    for (let i = 0; i < 10; i += 1) store.observe('ETHUSD', 3000 + i, i * 1000);
    // Cap keeps the newest 5.
    expect(store.samplesFor('ETHUSD', { nowMs: 9000 }).map((s) => s.price)).toEqual([3005, 3006, 3007, 3008, 3009]);
    // Window filter relative to nowMs drops everything older than 60s.
    expect(store.samplesFor('ETHUSD', { nowMs: 9000 + 80_000 })).toEqual([]);
  });

  it('tracks symbols and clears', () => {
    const store = createAiTraderSampleStore();
    store.observe('XAUUSD', 2380.5, 1000);
    store.observe('USDJPY', 151.2, 1000);
    expect(store.symbols().sort()).toEqual(['USDJPY', 'XAUUSD']);
    expect(store.latest('XAUUSD')?.price).toBe(2380.5);
    store.clear();
    expect(store.symbols()).toEqual([]);
    expect(store.latest('XAUUSD')).toBeNull();
  });
});
