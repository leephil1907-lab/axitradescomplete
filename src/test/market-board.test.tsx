import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import MarketsView from '../components/MarketsView';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { MarketQuote } from '../types';

/**
 * Axi-style instrument board regressions:
 *  - every catalogue instrument is listed with its live price (no six-symbol board)
 *  - Watchlist / CFDs / 24/7 Perps tabs and search filter the board
 *  - Price/Change header sorting puts the highest fixture price first
 *  - watchlist stars persist a favourite; ticket side toggle drives the
 *    Place order button; TP/SL fields stay collapsed until requested;
 *    the specs card shows real contract data for the selected symbol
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

beforeEach(() => {
  try { localStorage.clear(); } catch { /* ignore */ }
});

afterEach(() => cleanup());

async function renderBoard() {
  const utils = render(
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
    />,
  );
  await waitFor(() => expect(screen.getByText(new RegExp(`Markets \\(${CANONICAL_INSTRUMENTS.length}\\)`))).toBeTruthy());
  return utils;
}

describe('Axi-style market board', () => {
  it('lists the full catalogue with live prices', async () => {
    await renderBoard();
    expect(document.body.textContent).toContain('67,000.00');
    expect(document.body.textContent).toContain('BTC/USD');
    expect(document.body.textContent).toContain('ETH/USD');
  });

  it('Watchlist tab narrows the board to favourites only', async () => {
    await renderBoard();
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist' }));
    expect(screen.getByText('Markets (4)')).toBeTruthy();
  });

  it('24/7 Perps tab narrows the board to crypto instruments', async () => {
    await renderBoard();
    fireEvent.click(screen.getByRole('button', { name: /24\/7 Perps/ }));
    const cryptoCount = CANONICAL_INSTRUMENTS.filter(i => i.assetClass === 'Crypto').length;
    expect(screen.getByText(new RegExp(`Markets \\(${cryptoCount}\\)`))).toBeTruthy();
  });

  it('search filters the board by ticker', async () => {
    await renderBoard();
    fireEvent.change(screen.getByLabelText('Search terminal markets'), { target: { value: 'sol' } });
    expect(screen.getByText('Markets (1)')).toBeTruthy();
    expect(document.body.textContent).toContain('SOL/USD');
  });

  it('Price header sorting brings the highest priced instrument first', async () => {
    await renderBoard();
    fireEvent.click(screen.getByRole('button', { name: /Price/ }));
    const text = document.body.textContent || '';
    expect(text.indexOf('67,000.00')).toBeGreaterThanOrEqual(0);
    expect(text.indexOf('67,000.00')).toBeLessThan(text.indexOf('1.08500'));
  });

  it('starring an instrument adds it to the watchlist', async () => {
    await renderBoard();
    fireEvent.click(screen.getByLabelText('Add SOL/USD to watchlist'));
    fireEvent.click(screen.getByRole('button', { name: 'Watchlist' }));
    expect(screen.getByText('Markets (5)')).toBeTruthy();
    expect(document.body.textContent).toContain('SOL/USD');
  });

  it('side toggle drives the Place order button label', async () => {
    await renderBoard();
    expect(screen.getByRole('button', { name: 'Place Buy Order' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sell side' }));
    expect(screen.getByRole('button', { name: 'Place Sell Order' })).toBeTruthy();
  });

  it('TP/SL fields stay collapsed until requested', async () => {
    await renderBoard();
    // Ticket inputs specifically (Depth-of-Market below has its own SL/TP fields).
    expect(document.getElementById('terminal-stop-loss')).toBeNull();
    expect(document.getElementById('terminal-take-profit')).toBeNull();
    fireEvent.click(screen.getByLabelText(/take-profit \/ stop-loss/i));
    expect(document.getElementById('terminal-stop-loss')).toBeTruthy();
    expect(document.getElementById('terminal-take-profit')).toBeTruthy();
  });

  it('specs card shows real contract data for the selected symbol', async () => {
    await renderBoard();
    expect(screen.getByText('Instrument Specs')).toBeTruthy();
    expect(document.body.textContent).toContain('Contract size');
    expect(document.body.textContent).toContain('Minimum trade size');
    // BTCUSD catalogue row: 1 per lot, 0.01 minimum, 1:100 maximum leverage.
    expect(document.body.textContent).toContain('1:100');
  });
});
