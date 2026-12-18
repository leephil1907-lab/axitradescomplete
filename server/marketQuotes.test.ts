import { describe, expect, it } from 'vitest';
import { filterMarketQuotes } from './marketQuotes';

describe('market quote filtering', () => {
  const quotes = { EURUSD: { price: 1.1 }, USDMXN: { price: 19.9 } };

  it('keeps the full map when no symbol is requested', () => {
    expect(filterMarketQuotes(quotes, undefined)).toBe(quotes);
  });

  it('returns only the exact canonical quote and resolves aliases', () => {
    expect(filterMarketQuotes(quotes, 'usd-mxn')).toEqual({ USDMXN: { price: 19.9 } });
    expect(filterMarketQuotes(quotes, 'EUR/USD')).toEqual({ EURUSD: { price: 1.1 } });
  });

  it('does not leak another instrument for an unknown or empty symbol', () => {
    expect(filterMarketQuotes(quotes, 'NOT-A-MARKET')).toBeNull();
    expect(filterMarketQuotes(quotes, '')).toBeNull();
  });
});
