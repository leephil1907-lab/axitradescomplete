import { describe, expect, it } from 'vitest';
import { CANONICAL_INSTRUMENTS } from '../src/data';
import {
  COINGECKO_IDS,
  CoinGeckoApiError,
  coinGeckoBackoffMs,
  coinGeckoIdsFor,
  coinGeckoMarketState,
  coinGeckoRequestUrl,
  fetchCoinGeckoQuotes,
  parseCoinGeckoRetryAfter,
  resolveCoinGeckoAuthMode,
} from './coinGecko';

const noKeys = { apiKey: '', proApiKey: '' } as const;

describe('CoinGecko market-data adapter', () => {
  it('maps every canonical crypto instrument to a provider identity', () => {
    const cryptoSymbols = CANONICAL_INSTRUMENTS
      .filter(instrument => instrument.assetClass === 'Crypto')
      .map(instrument => instrument.symbol);
    expect(cryptoSymbols.length).toBeGreaterThan(0);
    for (const symbol of cryptoSymbols) expect(COINGECKO_IDS[symbol], symbol).toBeTruthy();
    expect(coinGeckoIdsFor(cryptoSymbols)).toHaveLength(cryptoSymbols.length);
  });

  it('uses current provider identities for the renamed/ambiguous assets', () => {
    expect(COINGECKO_IDS.STXUSD).toBe('blockstack');
    expect(COINGECKO_IDS.POLUSD).toBe('polygon-ecosystem-token');
    expect(COINGECKO_IDS.POLUSD).not.toBe('matic-network');
    expect(COINGECKO_IDS.NEARUSD).toBe('near');
    expect(COINGECKO_IDS.NEARUSD).not.toBe('near-protocol');
    expect(COINGECKO_IDS.TONUSD).toBe('the-open-network');
    expect(COINGECKO_IDS.TONUSD).not.toBe('toncoin');
  });

  it('distinguishes paid, demo, and keyless update policies', () => {
    expect(resolveCoinGeckoAuthMode('', '')).toBe('keyless');
    expect(resolveCoinGeckoAuthMode('demo-secret', '')).toBe('demo');
    expect(resolveCoinGeckoAuthMode('demo-secret', 'pro-secret')).toBe('pro');
  });

  it('parses Retry-After and backs off exponentially without shortening it', () => {
    const now = Date.parse('2026-12-18T09:00:00.000Z');
    expect(parseCoinGeckoRetryAfter('120', now)).toBe(120_000);
    expect(parseCoinGeckoRetryAfter(new Date(now + 45_000).toUTCString(), now)).toBe(45_000);
    expect(parseCoinGeckoRetryAfter('not-a-date', now)).toBeNull();
    expect(coinGeckoBackoffMs(null, 1, 65_000)).toBe(65_000);
    expect(coinGeckoBackoffMs(null, 2, 65_000)).toBe(130_000);
    expect(coinGeckoBackoffMs(400_000, 1, 65_000)).toBe(400_000);
  });

  it('requests one batched USD simple-price query with freshness fields', () => {
    const url = new URL(coinGeckoRequestUrl(['bitcoin', 'ethereum']));
    expect(url.origin + url.pathname).toBe('https://api.coingecko.com/api/v3/simple/price');
    expect(url.searchParams.get('ids')).toBe('bitcoin,ethereum');
    expect(url.searchParams.get('vs_currencies')).toBe('usd');
    expect(url.searchParams.get('include_24hr_change')).toBe('true');
    expect(url.searchParams.get('include_last_updated_at')).toBe('true');
  });

  it('maps only real positive prices and preserves provider timestamps', async () => {
    let requestedUrl = '';
    let requestedHeaders: Record<string, string> = {};
    const fetcher = (async (input: any, init: any) => {
      requestedUrl = String(input);
      requestedHeaders = init.headers;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          bitcoin: { usd: 67000.25, usd_24h_change: 2.5, last_updated_at: 1_700_000_000 },
          ethereum: { usd: 0, usd_24h_change: 1, last_updated_at: 1_700_000_000 },
        }),
      } as Response;
    }) as typeof fetch;

    const quotes = await fetchCoinGeckoQuotes(['BTCUSD', 'ETHUSD', 'NOT_A_COIN'], {
      ...noKeys,
      fetcher,
      now: 1_700_000_100_000,
    });
    expect(new URL(requestedUrl).searchParams.get('ids')).toBe('bitcoin,ethereum');
    expect(requestedHeaders['x-cg-demo-api-key']).toBeUndefined();
    expect(quotes.BTCUSD).toEqual({
      symbol: 'BTCUSD',
      price: 67000.25,
      change: 2.5,
      lastUpdated: 1_700_000_000_000,
      source: 'CoinGecko',
    });
    expect(quotes.ETHUSD).toBeUndefined();
    expect(quotes.NOT_A_COIN).toBeUndefined();
  });

  it('applies the provider price and preserves delayed or missing quote metadata', () => {
    const now = 1_700_000_100_000;
    const fresh = coinGeckoMarketState({
      symbol: 'BTCUSD', price: 67000.25, change: 2.5,
      lastUpdated: 1_700_000_099_000, source: 'CoinGecko',
    }, now, 70_000);
    expect(fresh).toMatchObject({
      price: 67000.25, change: 2.5, changeAvailable: true,
      lastUpdated: 1_700_000_099_000, stale: false, status: 'live',
      bookAvailable: false, source: 'CoinGecko Live Spot',
    });

    const delayed = coinGeckoMarketState({
      symbol: 'BTCUSD', price: 67000, change: null,
      lastUpdated: 0, source: 'CoinGecko',
    }, now, 70_000);
    expect(delayed).toMatchObject({
      price: 67000, change: 0, changeAvailable: false,
      lastUpdated: 0, stale: true, status: 'delayed',
    });
  });

  it('does not invent a fresh timestamp when the provider omits one', async () => {
    const fetcher = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ bitcoin: { usd: 67000, usd_24h_change: 1 } }),
    })) as unknown as typeof fetch;
    const quotes = await fetchCoinGeckoQuotes(['BTCUSD'], { ...noKeys, fetcher, now: 1_700_000_100_000 });
    expect(quotes.BTCUSD?.lastUpdated).toBe(0);
  });

  it('preserves an unavailable 24-hour change as null', async () => {
    const fetcher = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ bitcoin: { usd: 67000, usd_24h_change: null, last_updated_at: 1_700_000_000 } }),
    })) as unknown as typeof fetch;
    const quotes = await fetchCoinGeckoQuotes(['BTCUSD'], { ...noKeys, fetcher });
    expect(quotes.BTCUSD?.change).toBeNull();
  });

  it('uses the pro endpoint and key header without putting credentials in the URL', async () => {
    let requestedUrl = '';
    let requestedHeaders: Record<string, string> = {};
    const fetcher = (async (input: any, init: any) => {
      requestedUrl = String(input);
      requestedHeaders = init.headers;
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    }) as typeof fetch;
    await fetchCoinGeckoQuotes(['BTCUSD'], { ...noKeys, proApiKey: 'test-secret', fetcher });
    expect(requestedUrl.startsWith('https://pro-api.coingecko.com/')).toBe(true);
    expect(requestedUrl).not.toContain('test-secret');
    expect(requestedHeaders['x-cg-pro-api-key']).toBe('test-secret');
  });

  it('rejects provider errors with status and Retry-After instead of fabricating a quote', async () => {
    const fetcher = (async () => ({
      ok: false,
      status: 429,
      headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? '120' : null },
      json: async () => ({}),
    })) as unknown as typeof fetch;
    const request = fetchCoinGeckoQuotes(['BTCUSD'], { ...noKeys, fetcher, now: 1_700_000_000_000 });
    await expect(request).rejects.toBeInstanceOf(CoinGeckoApiError);
    await expect(request).rejects.toMatchObject({ status: 429, retryAfterMs: 120_000 });
  });
});
