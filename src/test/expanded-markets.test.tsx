import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { CANONICAL_INSTRUMENTS } from '../data';
import { EXPANDED_INSTRUMENTS } from '../data/expandedMarkets';
import { cryptoAssetByTicker } from '../data/cryptoAssets';
import { COINGECKO_IDS } from '../../server/coinGecko';
import { availableQuotePrice, usdConversionRate } from '../lib/market';
import type { MarketQuote } from '../types';
import ProductLanding from '../components/axi/ProductLanding';

function quote(symbol: string, price: number, status: MarketQuote['status'] = 'live'): MarketQuote {
  return {
    symbol,
    name: symbol,
    category: 'Forex',
    price,
    change: 0,
    changeAvailable: false,
    bookAvailable: false,
    bidDiff: 0,
    askDiff: 0,
    spread: 0,
    history: [],
    status,
    lastUpdated: 1,
  };
}

describe('expanded market catalogue', () => {
  it('contains unique instruments with explicit provider identities', () => {
    expect(EXPANDED_INSTRUMENTS).toHaveLength(61);
    expect(CANONICAL_INSTRUMENTS).toHaveLength(152);
    expect(new Set(CANONICAL_INSTRUMENTS.map(item => item.symbol)).size).toBe(CANONICAL_INSTRUMENTS.length);
    expect(new Set(CANONICAL_INSTRUMENTS.map(item => item.id)).size).toBe(CANONICAL_INSTRUMENTS.length);
    expect(Object.fromEntries(['Crypto', 'Forex', 'Shares', 'Commodities', 'Indices'].map(category => [
      category,
      CANONICAL_INSTRUMENTS.filter(item => item.assetClass === category).length,
    ]))).toEqual({ Crypto: 67, Forex: 26, Shares: 32, Commodities: 15, Indices: 12 });
    for (const item of EXPANDED_INSTRUMENTS) {
      if (item.assetClass === 'Crypto') {
        expect(item.provider).toBe('CoinGecko');
        expect(COINGECKO_IDS[item.symbol]).toBe(item.providerSymbol);
      } else {
        expect(item.provider).toBe('Yahoo Finance');
        expect(item.providerSymbol).toBeTruthy();
      }
    }
  });

  it('ships a real icon identity for every canonical coin', () => {
    for (const item of CANONICAL_INSTRUMENTS.filter(entry => entry.assetClass === 'Crypto')) {
      const ticker = item.symbol.replace(/USD$/, '');
      const asset = cryptoAssetByTicker(ticker);
      expect(asset, item.symbol).toBeTruthy();
      expect(asset?.icon).toBe(`/crypto-icons/${ticker.toLowerCase()}.svg`);
      expect(existsSync(resolve(process.cwd(), 'public', asset!.icon.replace(/^\//, ''))), item.symbol).toBe(true);
    }
  });

  it('uses the verified Yahoo identities and US listing exchanges', () => {
    expect(CANONICAL_INSTRUMENTS.find(item => item.symbol === 'CHN50')?.providerSymbol).toBe('000001.SS');
    expect(CANONICAL_INSTRUMENTS.find(item => item.symbol === 'ORCL')?.exchange).toBe('NYSE');
    expect(CANONICAL_INSTRUMENTS.find(item => item.symbol === 'CRM')?.exchange).toBe('NYSE');
  });
});

describe('quote conversion boundaries', () => {
  const quotes = {
    EURUSD: quote('EURUSD', 1.2),
    USDJPY: quote('USDJPY', 150),
    USDMXN: quote('USDMXN', 17),
    ZEROUSD: quote('ZEROUSD', 0),
    STALEUSD: quote('STALEUSD', 2, 'stale'),
  };

  it('supports direct and inverse USD pairs without using zero or stale rates', () => {
    expect(usdConversionRate(quotes, 'EUR')).toBe(1.2);
    expect(usdConversionRate(quotes, 'JPY')).toBeCloseTo(1 / 150, 8);
    expect(usdConversionRate(quotes, 'MXN')).toBeCloseTo(1 / 17, 8);
    expect(usdConversionRate(quotes, 'USD')).toBe(1);
    expect(usdConversionRate(quotes, 'ZERO')).toBeNull();
    expect(usdConversionRate(quotes, 'STALE')).toBeNull();
    expect(availableQuotePrice(quotes, 'MISSING')).toBeNull();
  });
});

describe('product market references', () => {
  it('does not present a zero-price quote as available', () => {
    render(
      <ProductLanding
        product="cfds"
        quotes={{ EURUSD: quote('EURUSD', 0) }}
        setView={() => {}}
        openSignUp={() => {}}
      />,
    );
    const row = screen.getByText('EURUSD').closest('li');
    expect(row).toBeTruthy();
    expect(within(row as HTMLLIElement).getByText('Unavailable')).toBeTruthy();
  });
});
