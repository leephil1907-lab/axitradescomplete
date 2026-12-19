import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { CANONICAL_INSTRUMENTS, DEFAULT_MARKET_QUOTES } from '../data';
import type { MarketQuote } from '../types';
import { buildMarketQuoteSeed } from '../services/liveMarketFeed';
import { CRYPTO_FALLBACK_ICON, cryptoAssetByTicker } from '../data/cryptoAssets';
import TradingAssets from '../components/TradingAssets';

const root = process.cwd();

describe('canonical market asset catalogue and live quotes', () => {
  it('contains a broad, unique catalogue with accurate tickers and categories', () => {
    const symbols = CANONICAL_INSTRUMENTS.map(instrument => instrument.symbol);
    expect(CANONICAL_INSTRUMENTS.length).toBeGreaterThanOrEqual(85);
    expect(new Set(symbols).size).toBe(symbols.length);
    expect(CANONICAL_INSTRUMENTS.filter(instrument => instrument.assetClass === 'Crypto')).toHaveLength(67);
    expect(CANONICAL_INSTRUMENTS.filter(instrument => instrument.assetClass === 'Forex')).toHaveLength(26);
    expect(CANONICAL_INSTRUMENTS.filter(instrument => instrument.assetClass === 'Commodities')).toHaveLength(15);
    expect(CANONICAL_INSTRUMENTS.filter(instrument => instrument.assetClass === 'Indices')).toHaveLength(12);
    expect(CANONICAL_INSTRUMENTS.filter(instrument => instrument.assetClass === 'Shares')).toHaveLength(32);
    expect(symbols).toContain('BCHUSD');
    expect(symbols).toContain('XLMUSD');
    expect(symbols).toContain('AUDJPY');
    expect(symbols).toContain('AVGO');
    expect(symbols).toContain('PLTR');
  });

  it('seeds every canonical symbol as unavailable until a real API quote arrives', () => {
    const seed = buildMarketQuoteSeed(DEFAULT_MARKET_QUOTES, CANONICAL_INSTRUMENTS);
    expect(Object.keys(seed)).toHaveLength(CANONICAL_INSTRUMENTS.length);
    for (const symbol of ['BCHUSD', 'AUDJPY', 'AVGO', 'PLTR']) {
      expect(seed[symbol]).toMatchObject({ price: 0, lastUpdated: 0, status: 'unavailable', changeAvailable: false, bookAvailable: false });
    }
    // Legacy defaults contain old sample prices but are never rendered as live startup prices.
    expect(seed.BTCUSD.price).toBe(0);
  });

  it('renders provider-backed prices, accurate ticker labels, and current quote source', () => {
    const quotes = buildMarketQuoteSeed(DEFAULT_MARKET_QUOTES, CANONICAL_INSTRUMENTS);
    quotes.BTCUSD = {
      ...quotes.BTCUSD,
      price: 67123.45,
      change: 1.25,
      changeAvailable: true,
      bookAvailable: true,
      bidDiff: -1,
      askDiff: 1,
      spread: 2,
      lastUpdated: Date.now(),
      stale: false,
      status: 'live',
      source: 'Kraken Live Spot',
    } as MarketQuote;
    const openTerminal = vi.fn();
    render(<TradingAssets quotes={quotes} showToast={() => {}} onOpenTerminal={openTerminal} />);

    const table = screen.getByRole('table');
    expect(within(table).getByText('BTC/USD')).toBeTruthy();
    expect(within(table).getByText('67,123.45')).toBeTruthy();
    expect(within(table).getByText(/Kraken Live Spot/)).toBeTruthy();
    expect(within(table).getByText('Live reference quote')).toBeTruthy();
    expect(document.querySelector('img[src="/crypto-icons/btc.svg"]')).toBeTruthy();
    expect(document.body.textContent).not.toContain('67,842.50');
    expect(screen.getAllByText('Waiting for live quote').length).toBeGreaterThan(0);
  });

  it('shows added share tickers with their locally bundled brand marks and opens that symbol in the terminal', () => {
    const quotes = buildMarketQuoteSeed(DEFAULT_MARKET_QUOTES, CANONICAL_INSTRUMENTS);
    const openTerminal = vi.fn();
    render(<TradingAssets quotes={quotes} showToast={() => {}} onOpenTerminal={openTerminal} />);
    fireEvent.click(screen.getByRole('tab', { name: /Shares/ }));

    const avgoRow = screen.getByRole('row', { name: /AVGO/ });
    expect(within(avgoRow).getByText('AVGO')).toBeTruthy();
    expect(within(avgoRow).getByText('Broadcom Inc.')).toBeTruthy();
    expect(within(avgoRow).getByRole('img', { name: 'Broadcom logo' }).getAttribute('src')).toBe('/market-icons/AVGO.svg');
    fireEvent.click(within(avgoRow).getByRole('button', { name: /Trade/ }));
    expect(openTerminal).toHaveBeenCalledWith('AVGO');
  });

  it('makes search, persistent favorites, and the trading-terminal handoff easy to reach', () => {
    localStorage.removeItem('axi_market_favorites');
    const quotes = buildMarketQuoteSeed(DEFAULT_MARKET_QUOTES, CANONICAL_INSTRUMENTS);
    const openTerminal = vi.fn();
    render(<TradingAssets quotes={quotes} showToast={() => {}} onOpenTerminal={openTerminal} />);

    fireEvent.click(screen.getByRole('button', { name: /Favorites/ }));
    expect(screen.getByRole('row', { name: /BTC\/USD/ })).toBeTruthy();
    expect(screen.queryByRole('row', { name: /AUD\/JPY/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Favorites/ }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search markets' }), { target: { value: 'Broadcom' } });
    expect(screen.getByRole('row', { name: /AVGO/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Trading terminal/ }));
    expect(openTerminal).toHaveBeenCalledWith('BTCUSD');
  });

  it('resolves every canonical crypto instrument to its own bundled, non-fallback mark', () => {
    const coins = CANONICAL_INSTRUMENTS.filter(instrument => instrument.assetClass === 'Crypto');
    const icons = coins.map(instrument => {
      const asset = cryptoAssetByTicker(instrument.displaySymbol.split('/')[0]);
      expect(asset, instrument.symbol).toBeDefined();
      expect(asset?.icon).not.toBe(CRYPTO_FALLBACK_ICON);
      expect(asset?.icon.startsWith('/crypto-icons/')).toBe(true);
      expect(existsSync(resolve(root, `public${asset?.icon}`)), `${instrument.symbol} icon`).toBe(true);
      return asset?.icon;
    });
    expect(new Set(icons).size).toBe(coins.length);
  });

  it('bundles the real coin and listed-share marks and wires provider symbols to live quote handlers', () => {
    for (const ticker of ['bch', 'xlm', 'etc', 'xmr', 'zec', 'dash']) {
      expect(existsSync(resolve(root, `public/crypto-icons/${ticker}.svg`)), `${ticker} coin icon`).toBe(true);
    }
    for (const ticker of ['AVGO', 'CSCO', 'INTC', 'QCOM', 'V', 'MA', 'KO', 'MCD', 'NKE', 'PLTR']) {
      expect(existsSync(resolve(root, `public/market-icons/${ticker}.svg`)), `${ticker} share mark`).toBe(true);
    }

    expect(CANONICAL_INSTRUMENTS.find(instrument => instrument.symbol === 'US500')).toMatchObject({ providerSymbol: '^GSPC' });
    expect(CANONICAL_INSTRUMENTS.find(instrument => instrument.symbol === 'AVGO')).toMatchObject({ providerSymbol: 'AVGO' });
    expect(CANONICAL_INSTRUMENTS.find(instrument => instrument.symbol === 'AUDJPY')).toMatchObject({ providerSymbol: 'AUDJPY=X' });
    expect(CANONICAL_INSTRUMENTS.find(instrument => instrument.symbol === 'BCHUSD')).toMatchObject({ providerSymbol: 'BCHUSD' });
    expect(CANONICAL_INSTRUMENTS.find(instrument => instrument.symbol === 'POLUSD')).toMatchObject({ displaySymbol: 'POL/USD', provider: 'Kraken', providerSymbol: 'POLUSD' });
    expect(CANONICAL_INSTRUMENTS.some(instrument => instrument.symbol === 'MATICUSD')).toBe(false);
    const server = readFileSync(resolve(root, 'server.ts'), 'utf8');
    expect(server).toContain("LIVE_MARKETS[sym].bookAvailable = bid > 0 && ask > bid");
    expect(server).toContain("LIVE_MARKETS[internalSymbol].bookAvailable = false");
    expect(server).not.toContain('applySpread(');
  });
});
