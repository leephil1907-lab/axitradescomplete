/**
 * Formatting rules for anything derived from a market quote.
 *
 * A quote can legitimately be missing, stale, or free of a bid/ask pair — the
 * upstream feed (Yahoo Finance) publishes last price only, so `spread` and the
 * bid/ask offsets arrive as 0, not as a real spread. Printing those zeros is
 * wrong in two different ways: "0.00000" reads as a price of zero, and a zero
 * spread reads as a claim about execution cost that the feed never made.
 *
 * Everything in the UI goes through these helpers so a missing number renders
 * as a dash plus a reason, never as a fabricated value.
 */

export type QuoteLike = {
  price?: number | null;
  change?: number | null;
  changeAvailable?: boolean;
  bookAvailable?: boolean;
  spread?: number | null;
  bid?: number | null;
  ask?: number | null;
  bidDiff?: number | null;
  askDiff?: number | null;
  stale?: boolean;
  status?: string;
} | null | undefined;

/** A quote is usable when the feed sent a positive price that is not stale. */
export function hasPrice(quote: QuoteLike): boolean {
  return Boolean(quote) && typeof quote?.price === 'number' && Number.isFinite(quote.price) && (quote.price as number) > 0;
}

export function isStale(quote: QuoteLike): boolean {
  return Boolean(quote) && (quote?.stale === true || quote?.status === 'stale' || !hasPrice(quote));
}

export type QuoteBook = { bid: number | null; ask: number | null; spread: number | null };

const NO_BOOK: QuoteBook = { bid: null, ask: null, spread: null };

/**
 * Return a book only when the provider actually published one. Price-only
 * endpoints (including CoinGecko and Yahoo) have no bid, ask, or spread; their
 * numeric zero sentinels must not become a synthetic executable market.
 */
export function quoteBook(quote: QuoteLike): QuoteBook {
  if (!quote || !hasPrice(quote) || quote.bookAvailable !== true) return { ...NO_BOOK };
  const price = quote.price as number;
  const directBid = typeof quote.bid === 'number' && Number.isFinite(quote.bid) && quote.bid > 0
    ? quote.bid
    : null;
  const directAsk = typeof quote.ask === 'number' && Number.isFinite(quote.ask) && quote.ask > 0
    ? quote.ask
    : null;
  const bid = directBid ?? (typeof quote.bidDiff === 'number' && Number.isFinite(quote.bidDiff)
    ? price + quote.bidDiff
    : null);
  const ask = directAsk ?? (typeof quote.askDiff === 'number' && Number.isFinite(quote.askDiff)
    ? price + quote.askDiff
    : null);
  if (bid === null || ask === null || !Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= bid) {
    return { ...NO_BOOK };
  }
  return { bid, ask, spread: ask - bid };
}

/**
 * Digits per instrument. FX majors quote to 5 places (a pip is the 4th), JPY
 * pairs and most cross rates to 3, indices and equities to 2, and crypto needs
 * a range because BTC and a sub-dollar token cannot share a precision.
 */
export function priceDigits(symbol: string, price?: number | null): number {
  const s = symbol.toUpperCase();
  if (/^(BTC|ETH)/.test(s)) return 2;
  if (/JPY/.test(s)) return 3;
  if (/^(US500|US30|US100|UK100|DE30|GER30|SPX|NAS|DOW|HK50)/.test(s)) return 1;
  if (/^(XAU|XAG)/.test(s)) return 2;
  if (/^(AAPL|TSLA|NVDA|AMZN|MSFT|GOOGL|META|NFLX|ADS|TWTR)/.test(s)) return 2;
  if (typeof price === 'number' && price > 0 && price < 0.001) {
    // Preserve meaningful digits for tokens such as SHIB/PEPE instead of
    // rounding every micro-price to the same five-decimal display.
    return Math.min(10, Math.max(5, Math.ceil(-Math.log10(price)) + 2));
  }
  if (typeof price === 'number' && price > 0 && price < 1) return 5;
  return 5;
}

/**
 * Format a quote value without letting a tiny but real spread round to zero.
 * Ordinary values retain the instrument's normal fixed precision. Sub-0.001
 * values use eight significant digits, which preserves tokens such as SHIB
 * and PEPE while rounding away binary floating-point noise.
 */
export function formatQuoteAmount(value: number, fallbackDigits = 5): string {
  if (!Number.isFinite(value)) return '—';
  const absolute = Math.abs(value);
  if (absolute > 0 && absolute < 0.001) {
    const rounded = Number(value.toPrecision(8));
    return rounded.toLocaleString('en-US', {
      useGrouping: false,
      maximumSignificantDigits: 8,
    });
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: fallbackDigits,
    maximumFractionDigits: fallbackDigits,
  });
}

/** Format a price, or a dash when there is no usable price. */
export function formatPrice(symbol: string, quote: QuoteLike): string {
  if (!hasPrice(quote)) return '—';
  const value = quote!.price as number;
  return formatQuoteAmount(value, priceDigits(symbol, value));
}

/** Format a percentage change, or a dash when the feed gave none. */
export function formatChange(quote: QuoteLike, digits = 2): string {
  if (!hasPrice(quote) || quote?.changeAvailable === false) return '—';
  const change = quote?.change;
  if (typeof change !== 'number' || !Number.isFinite(change)) return '—';
  return `${change >= 0 ? '+' : ''}${change.toFixed(digits)}%`;
}

export function changeDirection(quote: QuoteLike): 'up' | 'down' | 'flat' {
  if (!hasPrice(quote)) return 'flat';
  const change = quote?.change;
  if (typeof change !== 'number' || !Number.isFinite(change) || change === 0) return 'flat';
  return change > 0 ? 'up' : 'down';
}

/**
 * A spread is only real when the feed actually published a bid/ask pair.
 * Yahoo Finance does not, so this returns null and the UI says so rather than
 * displaying "0" or a floating-point artefact of the offsets.
 */
export function formatSpread(symbol: string, quote: QuoteLike): string | null {
  // Validate the actual book rather than requiring both offsets to be non-zero:
  // a provider may legitimately place one side exactly on the mid-price.
  const book = quoteBook(quote);
  if (book.spread === null || book.spread <= 0) return null;
  const publishedSpread = quote?.spread;
  const spread = typeof publishedSpread === 'number' && Number.isFinite(publishedSpread) && publishedSpread > 0
    ? publishedSpread
    : book.spread;
  return formatQuoteAmount(spread, priceDigits(symbol, quote?.price));
}

/** Human label for why a quote is not showing a price. */
export function quoteStatusLabel(quote: QuoteLike): string {
  if (!quote) return 'Feed unavailable';
  if (!hasPrice(quote)) return 'No quote from feed';
  if (quote.status === 'closed') return 'Market closed · last price';
  if (quote.status === 'delayed') return 'Delayed quote';
  if (isStale(quote)) return 'Last quote is stale';
  return 'Live reference quote';
}

/** Short market-state chip, e.g. "Feed live" / "Feed stale". */
export function feedState(quotes: Record<string, QuoteLike>, symbols: string[]): 'live' | 'partial' | 'stale' | 'empty' {
  const considered = symbols.map(s => quotes[s]).filter(Boolean);
  if (considered.length === 0) return 'empty';
  const fresh = considered.filter(q => hasPrice(q) && !isStale(q)).length;
  if (fresh === 0) return 'stale';
  if (fresh < considered.length) return 'partial';
  return 'live';
}
