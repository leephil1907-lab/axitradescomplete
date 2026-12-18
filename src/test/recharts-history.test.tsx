import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import RechartsCandlestickChart from '../components/RechartsCandlestickChart';
import { marketHistoryLinePrice, parseMarketHistory } from '../lib/marketHistory';

function historyResponse(payload: unknown): Response {
  return { ok: true, json: async () => payload } as Response;
}

describe('market history honesty', () => {
  afterEach(() => vi.restoreAllMocks());

  it('parses quote-only observations without copying OHLC or volume fields', () => {
    const parsed = parseMarketHistory([{
      time: 1760000000,
      price: 1.5,
      quoteOnly: true,
      open: 1,
      high: 9,
      low: 0.1,
      close: 8,
      volume: 999,
    }]);
    expect(parsed.mode).toBe('quote-only');
    expect(parsed.points).toEqual([{ time: 1760000000, price: 1.5, quoteOnly: true }]);
    expect(parsed.points[0]).not.toHaveProperty('open');
    expect(parsed.points[0]).not.toHaveProperty('close');
    expect(parsed.points[0]).not.toHaveProperty('volume');
    expect(marketHistoryLinePrice(parsed.points[0])).toBe(1.5);
  });

  it('keeps mixed provider closes and observed quotes explicitly mixed', () => {
    const parsed = parseMarketHistory([
      { time: 1760000000, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 },
      { time: 1760000060, price: 1.6, quoteOnly: true },
    ]);
    expect(parsed.mode).toBe('mixed');
    expect(parsed.points.map(marketHistoryLinePrice)).toEqual([1.5, 1.6]);
    expect(parsed.points[0]).toMatchObject({ open: 1, high: 2, low: 0.5, close: 1.5 });
    expect(parsed.points[1]).not.toHaveProperty('open');
  });

  it('renders price-only history as a labelled line, not live OHLC or volume', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(historyResponse([
      { time: 1760000000, price: 1.5, quoteOnly: true },
    ]));
    render(<RechartsCandlestickChart symbol="INJUSD" currentPrice={1.6} />);
    expect(await screen.findByText(/Quote-only history: showing observed prices/)).toBeTruthy();
    expect(await screen.findByText('QUOTE-ONLY PRICE HISTORY')).toBeTruthy();
    const summary = screen.getByTestId('market-history-summary');
    expect(summary.textContent).toContain('Observed price: 1.50000');
    expect(summary.textContent).not.toContain('PROVIDER OHLC');
    expect(screen.getByRole('button', { name: 'Candles' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Vol' })).toHaveProperty('disabled', true);
    expect(screen.queryByText(/Key Support|Bullish Order Block/)).toBeNull();
  });

  it('labels mixed history instead of promoting it to candles', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(historyResponse([
      { time: 1760000000, open: 1, high: 2, low: 0.5, close: 1.5 },
      { time: 1760000060, price: 1.6, quoteOnly: true },
    ]));
    render(<RechartsCandlestickChart symbol="INJUSD" />);
    expect(await screen.findByText(/Mixed history: provider closes and observed quotes/)).toBeTruthy();
    expect(await screen.findByText('MIXED PRICE HISTORY')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Candles' })).toHaveProperty('disabled', true);
  });

  it('shows an honest empty state and does not seed drawings from chart bounds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(historyResponse([]));
    render(<RechartsCandlestickChart symbol="INJUSD" />);
    expect(await screen.findByText('No verified history')).toBeTruthy();
    expect(await screen.findByText('HISTORY UNAVAILABLE')).toBeTruthy();
    expect(screen.queryByText(/O:.*H:.*L:.*C:/)).toBeNull();
    expect(screen.queryByText(/Key Support|Bullish Order Block/)).toBeNull();
    expect(screen.getByRole('button', { name: /Support/ })).toHaveProperty('disabled', true);
  });

  it('does not auto-create support, resistance, or order-block claims for real OHLC', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(historyResponse([
      { time: 1760000000, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 },
    ]));
    render(<RechartsCandlestickChart symbol="INJUSD" currentPrice={9} />);
    expect(await screen.findByText('PROVIDER OHLC')).toBeTruthy();
    expect(screen.queryByText(/Key Support|Key Resistance|Bullish Order Block/)).toBeNull();
    expect(screen.getByTestId('market-history-summary').textContent).toContain('C: 1.50000');
    expect(screen.getByTestId('market-history-summary').textContent).not.toContain('9.00000');
  });
});
