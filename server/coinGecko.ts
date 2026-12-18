/**
 * Server-side CoinGecko market-data adapter.
 *
 * The browser never calls CoinGecko directly: keeping the request on the server
 * avoids CORS problems and keeps demo/pro API keys out of the client bundle.
 * Keyless simple/price is available without credentials, but it is a limited
 * shared-rate fallback. A quote is returned only when CoinGecko supplied a
 * positive USD price; missing prices and timestamps are never fabricated.
 */

export const COINGECKO_IDS: Readonly<Record<string, string>> = {
  BTCUSD: 'bitcoin',
  ETHUSD: 'ethereum',
  SOLUSD: 'solana',
  XRPUSD: 'ripple',
  DOGEUSD: 'dogecoin',
  BNBUSD: 'binancecoin',
  ADAUSD: 'cardano',
  AVAXUSD: 'avalanche-2',
  DOTUSD: 'polkadot',
  LINKUSD: 'chainlink',
  LTCUSD: 'litecoin',
  TRXUSD: 'tron',
  // CoinGecko currently labels this legacy Toncoin ID “Gram (prev. Toncoin)”.
  // Keep the Axi TON/USD instrument mapping while making that identity explicit.
  TONUSD: 'the-open-network',
  // `near` is the live NEAR Protocol API ID; `near-protocol` is not returned by
  // simple/price. Do not substitute the latter based on the display name.
  NEARUSD: 'near',
  SUIUSD: 'sui',
  SHIBUSD: 'shiba-inu',
  PEPEUSD: 'pepe',
  APTUSD: 'aptos',
  ARBUSD: 'arbitrum',
  OPUSD: 'optimism',
  INJUSD: 'injective-protocol',
  ICPUSD: 'internet-computer',
  RENDERUSD: 'render-token',
  FILUSD: 'filecoin',
  ATOMUSD: 'cosmos',
  HBARUSD: 'hedera-hashgraph',
  // CoinGecko's canonical Stacks asset id is `blockstack`; `stacks`
  // belongs to a different, illiquid asset and must not be used for STXUSD.
  STXUSD: 'blockstack',
  GRTUSD: 'the-graph',
  IMXUSD: 'immutable-x',
  LDOUSD: 'lido-dao',
  SEIUSD: 'sei-network',
  ALGOUSD: 'algorand',
  AAVEUSD: 'aave',
  UNIUSD: 'uniswap',
  // POL replaced MATIC. The old `matic-network` row is stale; use the
  // current Polygon ecosystem token id so Axi never serves an outdated price.
  POLUSD: 'polygon-ecosystem-token',
  BCHUSD: 'bitcoin-cash',
  XLMUSD: 'stellar',
  ETCUSD: 'ethereum-classic',
  XMRUSD: 'monero',
  ZECUSD: 'zcash',
  DASHUSD: 'dash',
  // Additional reference-market identities. These IDs were checked against
  // CoinGecko's search and simple-price endpoints; in particular, Synthetix
  // and Holo use their current `havven` and `holotoken` IDs.
  USDTUSD: 'tether',
  USDCUSD: 'usd-coin',
  DAIUSD: 'dai',
  CRVUSD: 'curve-dao-token',
  SUSHIUSD: 'sushi',
  MKRUSD: 'maker',
  SNXUSD: 'havven',
  SANDUSD: 'the-sandbox',
  MANAUSD: 'decentraland',
  VETUSD: 'vechain',
  EOSUSD: 'eos',
  NEOUSD: 'neo',
  XTZUSD: 'tezos',
  ONEUSD: 'harmony',
  HOTUSD: 'holotoken',
  CHZUSD: 'chiliz',
  ENJUSD: 'enjincoin',
  BATUSD: 'basic-attention-token',
  ZILUSD: 'zilliqa',
  WAVESUSD: 'waves',
  KSMUSD: 'kusama',
  AXSUSD: 'axie-infinity',
  FTMUSD: 'fantom',
  IOTAUSD: 'iota',
  KAVAUSD: 'kava',
  RUNEUSD: 'thorchain',
};

export interface CoinGeckoQuote {
  symbol: string;
  price: number;
  /** Null means the provider did not supply a 24-hour change. */
  change: number | null;
  /** Unix milliseconds; zero means the provider omitted its update timestamp. */
  lastUpdated: number;
  source: 'CoinGecko';
}

export interface CoinGeckoMarketState {
  price: number;
  change: number;
  changeAvailable: boolean;
  bookAvailable: false;
  bidDiff: 0;
  askDiff: 0;
  spread: 0;
  lastUpdated: number;
  stale: boolean;
  status: 'live' | 'delayed';
  source: 'CoinGecko Live Spot';
  maxAgeMs: number;
}

/** Convert a provider quote into market state without inventing freshness or change data. */
export function coinGeckoMarketState(
  quote: CoinGeckoQuote,
  now: number,
  maxAgeMs: number,
): CoinGeckoMarketState {
  const hasTimestamp = quote.lastUpdated > 0;
  const age = hasTimestamp ? Math.max(0, now - quote.lastUpdated) : Infinity;
  const delayed = !hasTimestamp || age > maxAgeMs;
  return {
    price: quote.price,
    change: quote.change ?? 0,
    changeAvailable: quote.change !== null && Number.isFinite(quote.change),
    // simple/price is a last-price endpoint, not an order book.
    bookAvailable: false,
    bidDiff: 0,
    askDiff: 0,
    spread: 0,
    lastUpdated: quote.lastUpdated,
    stale: delayed,
    status: delayed ? 'delayed' : 'live',
    source: 'CoinGecko Live Spot',
    maxAgeMs,
  };
}

export interface CoinGeckoFetchOptions {
  fetcher?: typeof fetch;
  now?: number;
  /** Demo/public API key. Leave empty when no key is configured. */
  apiKey?: string;
  /** Paid API key; when present it uses CoinGecko's pro endpoint and header. */
  proApiKey?: string;
  timeoutMs?: number;
}

export type CoinGeckoAuthMode = 'pro' | 'demo' | 'keyless';

/** Resolve the endpoint/update policy without ever putting a key in a URL. */
export function resolveCoinGeckoAuthMode(
  apiKey = process.env.COINGECKO_API_KEY,
  proApiKey = process.env.COINGECKO_PRO_API_KEY,
): CoinGeckoAuthMode {
  if (String(proApiKey || '').trim()) return 'pro';
  if (String(apiKey || '').trim()) return 'demo';
  return 'keyless';
}

/** An HTTP error with the provider status and optional Retry-After delay. */
export class CoinGeckoApiError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | null;

  constructor(status: number, retryAfterMs: number | null = null) {
    super(`CoinGecko simple price returned ${status}`);
    this.name = 'CoinGeckoApiError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

/** Parse either form of HTTP Retry-After (delta seconds or an HTTP date). */
export function parseCoinGeckoRetryAfter(
  value: string | null | undefined,
  now = Date.now(),
): number | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}

/**
 * Use exponential backoff for repeated 429s, while always honouring a longer
 * Retry-After. The base delay is the normal refresh interval for this auth
 * mode; the exponential component is capped but a provider delay is not.
 */
export function coinGeckoBackoffMs(
  retryAfterMs: number | null,
  attempt: number,
  baseMs: number,
): number {
  const base = Number.isFinite(baseMs) && baseMs > 0 ? baseMs : 65_000;
  const safeAttempt = Number.isFinite(attempt) ? Math.max(1, Math.floor(attempt)) : 1;
  const exponential = Math.min(300_000, base * 2 ** Math.min(safeAttempt - 1, 8));
  const providerDelay = retryAfterMs !== null && Number.isFinite(retryAfterMs)
    ? Math.max(0, retryAfterMs)
    : 0;
  return Math.max(base, exponential, providerDelay);
}

export function coinGeckoIdsFor(symbols: Iterable<string>): string[] {
  const ids = new Set<string>();
  for (const value of symbols) {
    const id = COINGECKO_IDS[String(value || '').toUpperCase()];
    if (id) ids.add(id);
  }
  return [...ids];
}

export function coinGeckoRequestUrl(ids: string[], pro = false): string {
  const query = new URLSearchParams({
    ids: ids.join(','),
    vs_currencies: 'usd',
    include_24hr_change: 'true',
    include_last_updated_at: 'true',
  });
  const base = pro ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
  return `${base}/simple/price?${query.toString()}`;
}

/**
 * Fetch a batch of simple-price quotes. The returned object is keyed by the
 * canonical Axi symbol, not by CoinGecko's asset id, so the existing quote feed
 * can consume it without another mapping layer.
 */
export async function fetchCoinGeckoQuotes(
  symbols: Iterable<string>,
  options: CoinGeckoFetchOptions = {},
): Promise<Record<string, CoinGeckoQuote>> {
  const requested = [...new Set([...symbols].map(symbol => String(symbol || '').toUpperCase()))];
  const ids = coinGeckoIdsFor(requested);
  if (!ids.length) return {};

  const proApiKey = (options.proApiKey ?? process.env.COINGECKO_PRO_API_KEY ?? '').trim();
  const apiKey = (options.apiKey ?? process.env.COINGECKO_API_KEY ?? '').trim();
  const fetcher = options.fetcher || fetch;
  const now = options.now ?? Date.now();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (proApiKey) headers['x-cg-pro-api-key'] = proApiKey;
  else if (apiKey) headers['x-cg-demo-api-key'] = apiKey;

  const response = await fetcher(coinGeckoRequestUrl(ids, Boolean(proApiKey)), {
    headers,
    signal: AbortSignal.timeout(options.timeoutMs ?? 5000),
  });
  if (!response.ok) {
    const retryAfterMs = parseCoinGeckoRetryAfter(response.headers?.get?.('retry-after'), now);
    throw new CoinGeckoApiError(response.status, retryAfterMs);
  }
  const payload = await response.json() as Record<string, any>;
  if (payload?.error) throw new Error(`CoinGecko simple price error: ${String(payload.error)}`);

  const quotes: Record<string, CoinGeckoQuote> = {};
  for (const symbol of requested) {
    const id = COINGECKO_IDS[symbol];
    if (!id) continue;
    const item = payload?.[id];
    const price = Number(item?.usd);
    if (!Number.isFinite(price) || price <= 0) continue;
    const rawChange = item?.usd_24h_change;
    const change = rawChange === null || rawChange === undefined || rawChange === ''
      ? null
      : Number(rawChange);
    const providerTimestamp = Number(item?.last_updated_at || 0) * 1000;
    quotes[symbol] = {
      symbol,
      price,
      change: change !== null && Number.isFinite(change) ? change : null,
      // A missing timestamp cannot be promoted to a fresh quote using the
      // request time. Zero makes the server/client mark it delayed instead.
      lastUpdated: Number.isFinite(providerTimestamp) && providerTimestamp > 0 ? providerTimestamp : 0,
      source: 'CoinGecko',
    };
  }
  return quotes;
}
