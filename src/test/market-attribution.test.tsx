import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import MarketDataAttribution from '../components/MarketDataAttribution';
import type { MarketQuote } from '../types';

function quote(symbol: string, source: string): MarketQuote {
  return {
    symbol,
    name: symbol,
    category: 'Crypto',
    price: 1,
    change: 0,
    changeAvailable: false,
    bookAvailable: false,
    bidDiff: 0,
    askDiff: 0,
    spread: 0,
    history: [],
    source,
  };
}

describe('CoinGecko market-data attribution', () => {
  it('shows linked attribution only for displayed CoinGecko rows', () => {
    const quotes = {
      BTCUSD: quote('BTCUSD', 'CoinGecko Live Spot'),
      ETHUSD: quote('ETHUSD', 'Kraken Live Spot'),
    };
    const { rerender } = render(<MarketDataAttribution quotes={quotes} symbols={['BTCUSD']} />);
    expect(screen.getByRole('link', { name: 'CoinGecko price data source' }).getAttribute('href')).toBe('https://www.coingecko.com/en/api');
    expect(screen.getByRole('link', { name: 'Price data provided by CoinGecko' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'CoinGecko logo' }).getAttribute('src')).toBe('/coingecko-logo.png');

    rerender(<MarketDataAttribution quotes={quotes} symbols={['ETHUSD']} />);
    expect(screen.queryByText('Price data provided by CoinGecko')).toBeNull();
  });
});
