import { CANONICAL_INSTRUMENTS } from '../data';
import { normalizeMarketSymbol } from '../data/marketSymbols';
import type { CanonicalInstrument, MarketQuote } from '../types';

const INSTRUMENTS_BY_SYMBOL = new Map(
  CANONICAL_INSTRUMENTS.map(instrument => [instrument.symbol, instrument]),
);

/** Resolve a canonical instrument, including legacy public aliases. */
export function marketInstrument(value: unknown): CanonicalInstrument | undefined {
  return INSTRUMENTS_BY_SYMBOL.get(normalizeMarketSymbol(value));
}

export function canonicalMarketSymbol(value: unknown): string {
  return normalizeMarketSymbol(value);
}

/**
 * Contract size is part of the instrument specification, not a symbol-name
 * heuristic. Unknown instruments deliberately get no notional multiplier.
 */
export function contractSizeFor(value: unknown): number {
  return marketInstrument(value)?.lotSize ?? 1;
}

/** Read a quote after normalizing legacy symbols at component boundaries. */
export function marketQuote(
  quotes: Record<string, MarketQuote> | undefined,
  value: unknown,
): MarketQuote | undefined {
  if (!quotes) return undefined;
  const canonical = canonicalMarketSymbol(value);
  return quotes[canonical] || quotes[String(value ?? '').toUpperCase()];
}

/** Return a positive, non-stale quote price without treating zero as a rate. */
export function availableQuotePrice(
  quotes: Record<string, MarketQuote> | undefined,
  value: unknown,
): number | null {
  const quote = marketQuote(quotes, value);
  if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) return null;
  if (quote.stale || quote.status === 'unavailable' || quote.status === 'stale') return null;
  return quote.price;
}

/**
 * Multiplier from one unit of `currency` to USD, using only catalogue quotes.
 * Both EURUSD-style direct pairs and USDJPY-style inverse pairs are supported.
 */
export function usdConversionRate(
  quotes: Record<string, MarketQuote> | undefined,
  currency: string,
): number | null {
  const code = String(currency || '').toUpperCase();
  if (code === 'USD') return 1;
  const direct = availableQuotePrice(quotes, `${code}USD`);
  if (direct !== null) return direct;
  const inverse = availableQuotePrice(quotes, `USD${code}`);
  return inverse !== null && inverse > 0 ? 1 / inverse : null;
}
