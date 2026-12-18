import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import TradingViewWidget, { getTradingViewSymbol } from '../components/TradingViewWidget';
import { CANONICAL_INSTRUMENTS } from '../data';
import { normalizeMarketSymbol } from '../data/marketSymbols';

 describe('instrument chart identities', () => {
  it('uses verified explicit external chart IDs', () => {
    expect(getTradingViewSymbol('NAS100')).toBe('NASDAQ:NDX');
    expect(getTradingViewSymbol('MATIC/USD')).toBe('COINBASE:POLUSD');
    expect(getTradingViewSymbol('ARBUSD')).toBe('COINBASE:ARBUSD');
    expect(getTradingViewSymbol('RENDERUSD')).toBe('CRYPTO:RENDERUSD');
    expect(getTradingViewSymbol('XAUEUR')).toBe('FOREXCOM:XAUEUR');
    expect(getTradingViewSymbol('XAUAUD')).toBe('FX_IDC:XAUAUD');
    expect(getTradingViewSymbol('EURUSD')).toBe('FX_IDC:EURUSD');
  });

  it('never invents a generic crypto chart or an external feed for an unknown symbol', () => {
    expect(getTradingViewSymbol('BNBUSD')).toBe('');
    expect(getTradingViewSymbol('INJUSD')).toBe('');
    // New forex pairs stay on their exact local history until a TradingView
    // identity has been verified; never guess a feed from the ticker.
    expect(getTradingViewSymbol('USDMXN')).toBe('');
    expect(getTradingViewSymbol('EURCHF')).toBe('');
    expect(getTradingViewSymbol('NOT-A-MARKET')).toBe('');
  });

  it('has an explicit chart decision for every canonical instrument', () => {
    for (const instrument of CANONICAL_INSTRUMENTS) {
      const chart = getTradingViewSymbol(instrument.symbol);
      if (chart) expect(chart).toMatch(/^[A-Z0-9_]+:.+/);
      expect(normalizeMarketSymbol(instrument.symbol)).toBe(instrument.symbol);
    }
  });

  it('renders an exact-symbol local history state instead of a generic external feed', () => {
    render(<TradingViewWidget symbol="INJUSD" />);
    expect(document.querySelector('[data-chart-symbol="INJUSD"]')).toBeTruthy();
    expect(screen.getByText('INJ/USD · price history')).toBeTruthy();
    expect(screen.getByText('Waiting for a verified price history from Kraken.')).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('loads exact-symbol server history for the local fallback chart', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [{ time: 1760000000, open: 1, high: 2, low: 0.5, close: 1.5 }],
    } as Response);
    try {
      render(<TradingViewWidget symbol="INJUSD" />);
      await waitFor(() => expect(document.querySelector('[data-history-source="server"]')).toBeTruthy());
      expect(fetchMock).toHaveBeenCalledWith('/api/markets/history?symbol=INJUSD&timeframe=1H');
      expect(document.querySelector('iframe')).toBeNull();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('labels price-only server history without inventing OHLC fields', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [{ time: 1760000000, price: 1.5, quoteOnly: true }],
    } as Response);
    try {
      render(<TradingViewWidget symbol="INJUSD" />);
      await waitFor(() => expect(document.querySelector('[data-history-mode="quote-only"]')).toBeTruthy());
      expect(screen.getByText(/Quote-only history: observed prices are shown as a line/)).toBeTruthy();
      expect(document.querySelector('iframe')).toBeNull();
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('keeps an unavailable state for unknown instruments', () => {
    render(<TradingViewWidget symbol="UNKNOWN" />);
    expect(screen.getByText(/Chart unavailable for this unknown instrument/)).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });
});
