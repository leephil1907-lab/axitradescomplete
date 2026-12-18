import { afterEach, describe, expect, it, vi } from 'vitest';
import { CANONICAL_INSTRUMENTS } from '../data';
import { liveMarketFeed } from '../services/liveMarketFeed';
import { formatChange } from '../lib/quoteDisplay';

const bitcoin = CANONICAL_INSTRUMENTS.find(instrument => instrument.symbol === 'BTCUSD')!;

function quoteResponse(overrides: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({
    BTCUSD: {
      price: 100,
      change: 0,
      changeAvailable: false,
      bookAvailable: false,
      bidDiff: 0,
      askDiff: 0,
      spread: 0,
      lastUpdated: Date.now() - 65_000,
      stale: false,
      status: 'live',
      source: 'CoinGecko Live Spot',
      maxAgeMs: 70_000,
      ...overrides,
    },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('live quote freshness and missing changes', () => {
  afterEach(() => {
    liveMarketFeed.stop();
    vi.restoreAllMocks();
  });

  it('uses the slower CoinGecko window and never promotes a missing timestamp to live', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => quoteResponse());
    liveMarketFeed.init({}, [bitcoin]);
    await vi.waitFor(() => expect(liveMarketFeed.getQuotes().BTCUSD?.price).toBe(100));

    const freshEnough = liveMarketFeed.getQuotes().BTCUSD!;
    expect(freshEnough.status).toBe('live');
    expect(freshEnough.changeAvailable).toBe(false);
    expect(formatChange(freshEnough)).toBe('—');

    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => quoteResponse({ lastUpdated: 0 }));
    await liveMarketFeed.fetchServerQuotes();
    const missingTimestamp = liveMarketFeed.getQuotes().BTCUSD!;
    expect(missingTimestamp.lastUpdated).toBe(0);
    expect(missingTimestamp.status).toBe('delayed');
    expect(missingTimestamp.stale).toBe(true);
  });
});
