import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LivePriceTicker from '../components/LivePriceTicker';
import type { MarketQuote } from '../types';

const quote = (overrides: Partial<MarketQuote>): MarketQuote => ({
  symbol: 'EURUSD',
  name: 'Euro / US Dollar',
  category: 'Forex',
  price: 1.0852,
  change: 0.42,
  changeAvailable: true,
  bidDiff: 0,
  askDiff: 0,
  spread: 0,
  history: [],
  status: 'live',
  ...overrides,
});

describe('LivePriceTicker', () => {
  it('renders real quote prices and opens the terminal at the symbol', () => {
    const onSelectSymbol = vi.fn();
    render(
      <LivePriceTicker
        quotes={{
          EURUSD: quote({ price: 1.0852, change: 0.42 }),
          BTCUSD: quote({ symbol: 'BTCUSD', name: 'Bitcoin', category: 'Crypto', price: 97420, change: -1.25 }),
        }}
        onSelectSymbol={onSelectSymbol}
      />,
    );
    expect(screen.getByRole('button', { name: /EURUSD 1\.08520, \+0\.42%/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /BTCUSD 97,420\.00, -1\.25%/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /BTCUSD/ }));
    expect(onSelectSymbol).toHaveBeenCalledWith('BTCUSD');
  });

  it('omits symbols without a usable quote instead of inventing prices', () => {
    render(
      <LivePriceTicker
        quotes={{
          EURUSD: quote({ status: 'unavailable', price: 0 }),
          XAUUSD: quote({ symbol: 'XAUUSD', name: 'Gold', category: 'Commodities', price: 2650.4, changeAvailable: false, change: 0 }),
        }}
        onSelectSymbol={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /EURUSD/ })).toBeNull();
    expect(screen.getByRole('button', { name: /XAUUSD 2,650/ })).toBeTruthy();
  });

  it('renders nothing when the feed has no usable quotes', () => {
    const { container } = render(<LivePriceTicker quotes={{}} onSelectSymbol={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });
});
