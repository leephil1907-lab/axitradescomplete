export interface MarketHistoryCandle {
  time: number;
  /** OHLC is present only for actual provider candles. */
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  /** Price-only fallback observations never include synthetic OHLC fields. */
  price?: number;
  volume?: number;
  quoteOnly?: boolean;
}

function validPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function validTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function recent<T>(items: T[], limit: number): T[] {
  return items.slice(-Math.max(1, limit));
}

/** Validate and normalize Kraken's OHLC envelope without inventing values. */
export function formatKrakenHistory(payload: any, limit = 48): MarketHistoryCandle[] {
  const result = payload?.result;
  if (!result || typeof result !== 'object') return [];
  const pairKey = Object.keys(result).find(key => key !== 'last' && Array.isArray(result[key]));
  const rows: any[] = pairKey ? result[pairKey] : [];
  const candles = rows.flatMap((row): MarketHistoryCandle[] => {
    if (!Array.isArray(row)) return [];
    const time = Math.floor(Number(row[0]));
    const open = Number(row[1]);
    const high = Number(row[2]);
    const low = Number(row[3]);
    const close = Number(row[4]);
    const volume = Number(row[6]);
    if (!validTime(time) || ![open, high, low, close].every(validPrice)) return [];
    return [{ time, open, high, low, close, ...(Number.isFinite(volume) && volume >= 0 ? { volume } : {}) }];
  }).sort((a, b) => a.time - b.time);
  return recent(candles, limit);
}

/** Validate Yahoo chart quotes and apply the provider's currency conversion. */
export function formatYahooHistory(
  result: any,
  convert: (value: unknown, currency: unknown) => number | null,
  limit = 48,
): MarketHistoryCandle[] {
  const rows: any[] = Array.isArray(result?.quotes) ? result.quotes : [];
  const currency = result?.meta?.currency;
  const candles = rows.flatMap((row): MarketHistoryCandle[] => {
    const time = Math.floor(new Date(row?.date).getTime() / 1000);
    const open = convert(row?.open, currency);
    const high = convert(row?.high, currency);
    const low = convert(row?.low, currency);
    const close = convert(row?.close, currency);
    if (!validTime(time) || ![open, high, low, close].every(validPrice)) return [];
    return [{ time, open: open!, high: high!, low: low!, close: close! }];
  }).sort((a, b) => a.time - b.time);
  return recent(candles, limit);
}

/**
 * Represent actual observed quote prints explicitly as quote-only points. The
 * caller must render these as a line, not as synthetic OHLC candles.
 */
export function formatObservedQuotes(
  points: Array<{ time: number; price: number }>,
  limit = 48,
): MarketHistoryCandle[] {
  const candles = points.flatMap(point => {
    const time = Math.floor(point.time / 1000);
    if (!validTime(time) || !validPrice(point.price)) return [];
    return [{
      time,
      price: point.price,
      quoteOnly: true,
    }];
  }).sort((a, b) => a.time - b.time);
  return recent(candles, limit);
}
