import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import MarketsView from '../components/MarketsView';
import MarketSessionsPanel from '../components/MarketSessionsPanel';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { MarketQuote } from '../types';

/**
 * Terminal expansion regressions:
 *  - the order ticket offers Spot (1:1) and Leverage modes
 *  - the ticket no longer claims order submission is unavailable
 *  - bot strategies are reachable from the terminal for the selected symbol
 *  - the instrument directory is paged and filterable (incl. Perps)
 */

const mkQuote = (partial: Partial<MarketQuote> & Pick<MarketQuote, 'symbol' | 'name' | 'category' | 'price'>): MarketQuote => ({
  change: 0,
  changeAvailable: true,
  bidDiff: 0,
  askDiff: 0,
  spread: 0,
  history: [],
  status: 'live',
  lastUpdated: Date.now(),
  source: 'test feed',
  ...partial,
});

// MarketsView's overview cards look up every canonical symbol, so the
// fixture covers the full catalogue (with BTCUSD/EURUSD priced distinctly).
const quotes: Record<string, MarketQuote> = Object.fromEntries(
  CANONICAL_INSTRUMENTS.map((instrument, index) => [
    instrument.symbol,
    mkQuote({
      symbol: instrument.symbol,
      name: instrument.name,
      category: instrument.assetClass,
      price: instrument.symbol === 'BTCUSD' ? 67000 : instrument.symbol === 'EURUSD' ? 1.085 : 100 + index,
      change: instrument.symbol === 'BTCUSD' ? 1.25 : instrument.symbol === 'EURUSD' ? -0.12 : index % 2 === 0 ? 0.5 : -0.5,
    }),
  ]),
);

afterEach(() => cleanup());

function renderTerminal(onOpenBot = vi.fn()) {
  return render(
    <MarketsView
      user={null}
      quotes={quotes}
      setQuotes={vi.fn()}
      openPositions={[]}
      setOpenPositions={vi.fn()}
      showToast={vi.fn()}
      balance={1000}
      setBalance={vi.fn()}
      liveBalance={1000}
      setLiveBalance={vi.fn()}
      closedPositions={[]}
      setClosedPositions={vi.fn()}
      priceAlerts={[]}
      setPriceAlerts={vi.fn()}
      setView={vi.fn()}
      initialSymbol="BTCUSD"
      onOpenBot={onOpenBot}
    />,
  );
}

describe('expanded trading terminal', () => {
  it('offers Spot and Leverage modes, with spot settling 1:1', async () => {
    renderTerminal();
    // The skeleton clears on a 0ms timer before the ticket renders.
    await waitFor(() => expect(screen.getByRole('tablist', { name: /trading mode/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Spot · 1:1' }));
    expect(screen.getByText(/spot trading — settles 1:1/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '500x' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^leverage$/i }));
    expect(screen.getByRole('button', { name: '500x' })).toBeTruthy();
  });

  it('no longer claims order submission is unavailable', async () => {
    renderTerminal();
    await waitFor(() => expect(screen.getByText('Sign in to trade')).toBeTruthy());
    expect(screen.queryByText('Order submission unavailable')).toBeNull();
  });

  it('routes a strategy click to the bot for the selected symbol', async () => {
    const onOpenBot = vi.fn();
    renderTerminal(onOpenBot);
    await waitFor(() => expect(screen.getByText(/run a strategy on/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Momentum' }));
    expect(onOpenBot).toHaveBeenCalledWith('BTCUSD');
  });

  it('filters the watchlist to perpetuals (crypto) only', async () => {
    renderTerminal();
    await waitFor(() => expect(screen.getByText(new RegExp(`Markets \\(${CANONICAL_INSTRUMENTS.length}\\)`))).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /24\/7 Perps/ }));
    const cryptoCount = CANONICAL_INSTRUMENTS.filter(i => i.assetClass === 'Crypto').length;
    expect(screen.getByText(new RegExp(`Markets \\(${cryptoCount}\\)`))).toBeTruthy();
  });
});

describe('instrument directory', () => {
  it('pages through the catalogue instead of listing it endlessly', () => {
    render(<MarketSessionsPanel quotes={quotes} onTrade={vi.fn()} onBot={vi.fn()} />);
    expect(screen.getByText(/Page 1 of \d+/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /next page of instruments/i }));
    expect(screen.getByText(/Page 2 of \d+/)).toBeTruthy();
  });

  it('Perps filter narrows the directory to crypto instruments', () => {
    render(<MarketSessionsPanel quotes={quotes} onTrade={vi.fn()} onBot={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Perps' }));
    const cryptoCount = CANONICAL_INSTRUMENTS.filter(i => i.assetClass === 'Crypto').length;
    expect(screen.getByText(new RegExp(`of ${cryptoCount} instruments`))).toBeTruthy();
  });

  it('Trade and bot actions hand the instrument to the terminal handlers', () => {
    const onTrade = vi.fn();
    const onBot = vi.fn();
    render(<MarketSessionsPanel quotes={quotes} onTrade={onTrade} onBot={onBot} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Trade' })[0]);
    expect(onTrade).toHaveBeenCalledWith(expect.any(String));
    fireEvent.click(screen.getAllByLabelText(/run bot strategy on/i)[0]);
    expect(onBot).toHaveBeenCalledWith(expect.any(String));
  });
});
