import { normalizeMarketSymbol } from '../src/data/marketSymbols';

/**
 * Preserve the existing quote-map response shape while allowing a single
 * canonical instrument (or a legacy alias) to be requested.
 */
export function filterMarketQuotes<T>(quotes: Record<string, T>, requested: unknown): Record<string, T> | null {
  if (requested === undefined) return quotes;
  const symbol = normalizeMarketSymbol(requested);
  if (!symbol || !Object.prototype.hasOwnProperty.call(quotes, symbol)) return null;
  return { [symbol]: quotes[symbol] };
}
