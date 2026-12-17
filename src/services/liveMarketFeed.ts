import { CanonicalInstrument, MarketQuote } from '../types';

type LiveQuoteListener = (quotes: Record<string, MarketQuote>) => void;

/**
 * Create the initial zero-price catalogue without presenting old sample/default
 * prices as if they were live. This also includes every canonical instrument,
 * including ones that do not have a legacy DEFAULT_MARKET_QUOTES entry.
 */
export function buildMarketQuoteSeed(
  initialQuotes: Record<string, MarketQuote>,
  instruments: CanonicalInstrument[] = []
): Record<string, MarketQuote> {
  const catalogQuotes = Object.fromEntries(instruments.map(instrument => [instrument.symbol, {
    symbol: instrument.symbol,
    name: instrument.name,
    category: instrument.assetClass,
    price: 0,
    change: 0,
    changeAvailable: false,
    bookAvailable: false,
    bidDiff: 0,
    askDiff: 0,
    spread: 0,
    history: [],
  } as MarketQuote]));
  return Object.fromEntries(Object.entries({ ...catalogQuotes, ...initialQuotes }).map(([symbol, quote]) => [symbol, {
    ...quote,
    price: 0,
    change: 0,
    changeAvailable: false,
    bookAvailable: false,
    bidDiff: 0,
    askDiff: 0,
    spread: 0,
    history: [],
    lastUpdated: 0,
    stale: true,
    status: 'unavailable',
  }]));
}

/** The API server is the sole quote authority; browser-side reference rates and duplicate sockets are excluded. */
class LiveMarketFeedService {
  private listeners = new Set<LiveQuoteListener>();
  private currentQuotes: Record<string, MarketQuote> = {};
  private isRunning = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private staleTimer: ReturnType<typeof setInterval> | null = null;
  private flashStates: Record<string, 'up' | 'down' | null> = {};
  private readonly maxQuoteAgeMs = 15_000;
  private requestInFlight = false;

  public init(initialQuotes: Record<string, MarketQuote>, instruments: CanonicalInstrument[] = []) {
    this.currentQuotes = buildMarketQuoteSeed(initialQuotes, instruments);
    this.notify();
    if (!this.isRunning) this.start();
  }

  public subscribe(listener: LiveQuoteListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.currentQuotes });
    return () => this.listeners.delete(listener);
  }

  public getQuotes(): Record<string, MarketQuote> { return { ...this.currentQuotes }; }
  public getFlash(symbol: string): 'up' | 'down' | null { return this.flashStates[symbol] || null; }

  private start() {
    this.isRunning = true;
    void this.fetchServerQuotes();
    this.pollTimer = setInterval(() => void this.fetchServerQuotes(), 2000);
    this.staleTimer = setInterval(() => this.markStaleQuotes(), 1000);
  }

  private markStaleQuotes() {
    const now = Date.now();
    let changed = false;
    for (const [symbol, quote] of Object.entries(this.currentQuotes)) {
      if (quote.status === 'live' && (!quote.lastUpdated || now - quote.lastUpdated > this.maxQuoteAgeMs)) {
        this.currentQuotes[symbol] = { ...quote, stale: true, status: 'stale' };
        changed = true;
      }
    }
    if (changed) this.notify();
  }

  private notify() {
    const snapshot = { ...this.currentQuotes };
    for (const listener of this.listeners) {
      try { listener(snapshot); }
      catch (error) { console.error('[liveMarketFeed] subscriber error:', error); }
    }
  }

  public async fetchServerQuotes() {
    if (this.requestInFlight || !this.isRunning) return;
    this.requestInFlight = true;
    try {
      const response = await fetch('/api/markets/quotes', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Market quote endpoint returned ${response.status}`);
      const payload = await response.json();
      const receivedAt = Date.now();
      let changed = false;

      for (const symbol of Object.keys(this.currentQuotes)) {
        const item = payload?.[symbol];
        const timestamp = Number(item?.lastUpdated || 0);
        // The upstream feed can publish a price that it itself flags as stale
        // (market closed, upstream hiccup). That price is still real and was
        // really published — dropping it left the board showing the initialised
        // 0, which reads as a price of zero. Accept any positive price and carry
        // the staleness through to the UI so it can be labelled instead.
        const hasRealPrice = item && Number.isFinite(item.price) && item.price > 0;

        if (!hasRealPrice) {
          const existing = this.currentQuotes[symbol];
          if (existing.status === 'live' && (!timestamp || receivedAt - timestamp > this.maxQuoteAgeMs)) {
            this.currentQuotes[symbol] = { ...existing, stale: true, status: 'stale' };
            changed = true;
          }
          continue;
        }

        const sourceStatus = ['closed', 'delayed'].includes(String(item.status))
          ? item.status as 'closed' | 'delayed'
          : undefined;
        const upstreamStale = item.stale === true || item.status === 'stale' || Boolean(sourceStatus)
          || !Number.isFinite(timestamp) || timestamp <= 0
          || receivedAt - timestamp > this.maxQuoteAgeMs;

        const existing = this.currentQuotes[symbol];
        const history = [...(existing.history || [])];
        if (existing.price > 0 && existing.price !== item.price) {
          this.flashStates[symbol] = item.price > existing.price ? 'up' : 'down';
          setTimeout(() => { this.flashStates[symbol] = null; }, 900);
        }
        if (history[history.length - 1] !== item.price) history.push(item.price);
        while (history.length > 48) history.shift();

        this.currentQuotes[symbol] = {
          ...existing, price: item.price,
          change: Number.isFinite(item.change) ? item.change : existing.change,
          changeAvailable: item.changeAvailable === true || (item.changeAvailable !== false && Number.isFinite(item.change)),
          bookAvailable: item.bookAvailable === true && Number.isFinite(item.spread) && item.spread > 0,
          bidDiff: item.bookAvailable === true && Number.isFinite(item.bidDiff) ? item.bidDiff : 0,
          askDiff: item.bookAvailable === true && Number.isFinite(item.askDiff) ? item.askDiff : 0,
          spread: item.bookAvailable === true && Number.isFinite(item.spread) ? item.spread : 0,
          history, lastUpdated: timestamp || existing.lastUpdated,
          stale: upstreamStale,
          status: sourceStatus || (upstreamStale ? 'stale' : 'live'),
          source: item.source || 'Verified upstream feed'
        } as MarketQuote;
        changed = true;
      }
      if (changed) this.notify();
    } catch (error) {
      console.warn('[liveMarketFeed] live quote request failed:', error);
    } finally {
      this.requestInFlight = false;
    }
  }

  public stop() {
    this.isRunning = false;
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.staleTimer) clearInterval(this.staleTimer);
    this.pollTimer = null;
    this.staleTimer = null;
  }
}

export const liveMarketFeed = new LiveMarketFeedService();
