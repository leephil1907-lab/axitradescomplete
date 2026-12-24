import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarketDirectory } from '../components/axi/MarketPages';
import type { MarketQuote } from '../types';

function quote(symbol: string, category: MarketQuote['category'], price: number, change: number): MarketQuote {
  return {
    symbol,
    name: symbol,
    category,
    price,
    change,
    bidDiff: -0.01,
    askDiff: 0.01,
    spread: 0.02,
    history: [price],
  };
}

describe('MarketDirectory top movers', () => {
  it('shows the biggest % changers first, linking to their instrument pages', () => {
    const quotes = {
      EURUSD: quote('EURUSD', 'Forex', 1.08, 0.1),
      GBPUSD: quote('GBPUSD', 'Forex', 1.27, -2.5),
      BTCUSD: quote('BTCUSD', 'Crypto', 97000, 5.25),
      ETHUSD: quote('ETHUSD', 'Crypto', 3400, -1.0),
      XAUUSD: quote('XAUUSD', 'Commodities', 2650, 0.75),
    };
    const { container } = render(<MarketDirectory quotes={quotes} navigate={vi.fn()} />);

    expect(screen.getByText('TOP MOVERS')).toBeTruthy();
    const chips = [...container.querySelectorAll('.market-mover-chip')];
    expect(chips).toHaveLength(5);
    // Ordered by absolute % change, biggest first.
    expect(chips[0].textContent).toContain('BTC/USD');
    expect(chips[0].textContent).toContain('+5.25%');
    expect(chips[1].textContent).toContain('GBP/USD');
    expect(chips[1].textContent).toContain('-2.50%');
    expect(chips[4].textContent).toContain('+0.10%');
    expect(chips[0].getAttribute('href')).toBe('/markets/crypto/btcusd');
  });

  it('omits the strip when no instrument has a usable change', () => {
    const quotes = {
      EURUSD: { ...quote('EURUSD', 'Forex', 1.08, 0.1), changeAvailable: false },
    };
    render(<MarketDirectory quotes={quotes} navigate={vi.fn()} />);
    expect(screen.queryByText('TOP MOVERS')).toBeNull();
  });
});
