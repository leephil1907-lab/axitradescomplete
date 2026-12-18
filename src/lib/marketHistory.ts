export interface MarketHistoryPoint {
  time: number;
  /** Present only for an observed quote, never alongside invented OHLC. */
  price?: number;
  /** Present only when the provider supplied a complete OHLC row. */
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  quoteOnly: boolean;
}

export type MarketHistoryMode = 'empty' | 'ohlc' | 'quote-only' | 'mixed';

export interface ParsedMarketHistory {
  points: MarketHistoryPoint[];
  mode: MarketHistoryMode;
}

function validTime(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function validPrice(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function validVolume(value: unknown): value is number | string {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0;
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0;
}

/**
 * Parse the two deliberately different history contracts returned by the
 * server. Invalid rows are discarded rather than repaired with demo values.
 * A mixed response remains mixed; it is never silently promoted to OHLC.
 */
export function parseMarketHistory(raw: unknown): ParsedMarketHistory {
  if (!Array.isArray(raw)) return { points: [], mode: 'empty' };

  const points = raw.flatMap((candidate): MarketHistoryPoint[] => {
    if (!candidate || typeof candidate !== 'object') return [];
    const row = candidate as Record<string, unknown>;
    const time = Math.floor(Number(row.time));
    if (!validTime(time)) return [];

    if (row.quoteOnly === true) {
      const price = Number(row.price);
      if (!validPrice(price)) return [];
      // Do not copy close/OHLC/volume from a quote-only row, even if a malformed
      // upstream payload happens to contain those fields.
      return [{ time, price, quoteOnly: true }];
    }

    const open = Number(row.open);
    const high = Number(row.high);
    const low = Number(row.low);
    const close = Number(row.close);
    if (![open, high, low, close].every(validPrice)) return [];
    return [{
      time,
      open,
      high,
      low,
      close,
      quoteOnly: false,
      ...(validVolume(row.volume) ? { volume: Number(row.volume) } : {}),
    }];
  }).sort((a, b) => a.time - b.time);

  if (!points.length) return { points: [], mode: 'empty' };
  const quoteCount = points.filter(point => point.quoteOnly).length;
  const mode: MarketHistoryMode = quoteCount === points.length
    ? 'quote-only'
    : quoteCount === 0 ? 'ohlc' : 'mixed';
  return { points, mode };
}

/** The observed price used by a price-line view; no OHLC is synthesized. */
export function marketHistoryLinePrice(point: MarketHistoryPoint): number {
  const value = point.quoteOnly ? point.price : point.close;
  if (!validPrice(value ?? Number.NaN)) throw new Error('History point has no observed price.');
  return value!;
}
