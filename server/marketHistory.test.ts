import { describe, expect, it } from 'vitest';
import { formatKrakenHistory, formatObservedQuotes, formatYahooHistory } from './marketHistory';

describe('market history normalization', () => {
  it('keeps the most recent valid Kraken candles and drops malformed rows', () => {
    const rows = [1, 2, 3].map((time, index) => [time * 60, 10 + index, 12 + index, 9 + index, 11 + index, 0, 100]);
    rows.push(['bad', 1, 2, 1, 2, 0, 1] as any);
    const result = formatKrakenHistory({ result: { XBTUSD: rows, last: 3 } }, 2);
    expect(result.map(candle => candle.time)).toEqual([120, 180]);
    expect(result[0].close).toBe(12);
  });

  it('normalizes Yahoo currency units and rejects incomplete candles', () => {
    const result = formatYahooHistory({
      meta: { currency: 'USX' },
      quotes: [
        { date: new Date(1760000000000), open: 100, high: 120, low: 90, close: 110 },
        { date: new Date(1760000060000), open: 100, high: null, low: 90, close: 110 },
      ],
    }, (value, currency) => value == null ? null : Number(value) * (currency === 'USX' ? 0.01 : 1), 10);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ open: 1, high: 1.2, low: 0.9, close: 1.1 });
  });

  it('marks observed quote fallbacks instead of presenting them as OHLC candles', () => {
    const result = formatObservedQuotes([{ time: 1760000000000, price: 19.9 }]);
    expect(result[0]).toEqual({ time: 1760000000, price: 19.9, quoteOnly: true });
    expect(result[0]).not.toHaveProperty('open');
    expect(result[0]).not.toHaveProperty('high');
    expect(result[0]).not.toHaveProperty('low');
    expect(result[0]).not.toHaveProperty('close');
  });
});
