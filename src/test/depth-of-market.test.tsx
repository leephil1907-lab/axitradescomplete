import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import DepthOfMarket, { buildDomLadder, domStepFor } from '../components/DepthOfMarket';
import type { MarketQuote } from '../types';

/**
 * Depth of Market: indicative ladder derived from the last price, one-click
 * market trading at the touch, pending stops deeper in the ladder, limit
 * shortcuts at the touch, own-order tags, and honest empty states.
 */

const quote: MarketQuote = {
  symbol: 'EURUSD',
  name: 'Euro / US Dollar',
  category: 'Forex',
  price: 1.085,
  change: 0.1,
  changeAvailable: true,
  bidDiff: 0,
  askDiff: 0,
  spread: 0,
  history: [],
  status: 'live',
  lastUpdated: Date.now(),
  source: 'test feed',
};

afterEach(() => cleanup());

describe('DOM ladder math', () => {
  it('builds asks ascending from the best ask and bids descending from the best bid', () => {
    const ladder = buildDomLadder(100, 0.5, 6);
    expect(ladder.bestAsk).toBeCloseTo(100.5);
    expect(ladder.bestBid).toBeCloseTo(99.5);
    expect(ladder.asks).toHaveLength(6);
    expect(ladder.bids).toHaveLength(6);
    expect(ladder.asks[0]).toBeCloseTo(100.5);
    expect(ladder.asks[5]).toBeCloseTo(103);
    expect(ladder.bids[0]).toBeCloseTo(99.5);
    expect(ladder.bids[5]).toBeCloseTo(97);
  });

  it('scales the step to the instrument and the price level', () => {
    expect(domStepFor('EURUSD', 1.085)).toBeGreaterThanOrEqual(1.085 * 0.0002);
    expect(domStepFor('BTCUSD', 67000)).toBeGreaterThanOrEqual(67000 * 0.0002);
    expect(domStepFor('BTCUSD', 67000)).toBeGreaterThan(1);
  });
});

describe('DepthOfMarket panel', () => {
  it('trades at market from the best levels and places stops deeper in the ladder', () => {
    const onMarket = vi.fn();
    const onPending = vi.fn();
    render(<DepthOfMarket symbol="EURUSD" quote={quote} volume={0.1} onMarket={onMarket} onPending={onPending} />);

    fireEvent.click(screen.getByRole('button', { name: /buy at market/i }));
    expect(onMarket).toHaveBeenCalledTimes(1);
    expect(onMarket.mock.calls[0][0]).toBe('BUY');

    fireEvent.click(screen.getByRole('button', { name: /sell at market/i }));
    expect(onMarket.mock.calls[1][0]).toBe('SELL');

    fireEvent.click(screen.getAllByRole('button', { name: /place buy stop/i })[0]);
    expect(onPending).toHaveBeenCalledWith('BUY', 'STOP', expect.any(Number), expect.anything());
    const buyStopPrice = onPending.mock.calls[0][2] as number;
    expect(buyStopPrice).toBeGreaterThan(quote.price);

    fireEvent.click(screen.getAllByRole('button', { name: /place sell stop/i })[0]);
    const sellStopPrice = onPending.mock.calls[1][2] as number;
    expect(sellStopPrice).toBeLessThan(quote.price);
  });

  it('places limit orders at the touch and tags working orders in the ladder', () => {
    const onPending = vi.fn();
    const step = domStepFor('EURUSD', quote.price);
    const bestBid = quote.price - step;
    render(
      <DepthOfMarket
        symbol="EURUSD"
        quote={quote}
        volume={0.1}
        onMarket={vi.fn()}
        onPending={onPending}
        workingOrders={[{ id: 'w1', side: 'BUY', orderType: 'LIMIT', price: bestBid, volume: 0.1 }]}
      />,
    );
    expect(screen.getByText(/BL 0\.10/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /buy limit at best bid/i }));
    expect(onPending).toHaveBeenCalledWith('BUY', 'LIMIT', expect.closeTo(bestBid, 10), expect.anything());
  });

  it('passes optional SL/TP levels through to the order intent', () => {
    const onMarket = vi.fn();
    render(<DepthOfMarket symbol="EURUSD" quote={quote} volume={0.1} onMarket={onMarket} onPending={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/stop loss/i), { target: { value: '1.0800' } });
    fireEvent.change(screen.getByLabelText(/take profit/i), { target: { value: '1.0900' } });
    fireEvent.click(screen.getByRole('button', { name: /buy at market/i }));
    expect(onMarket.mock.calls[0][1]).toEqual({ stopLoss: 1.08, takeProfit: 1.09 });
  });

  it('waits honestly for a live feed and disables the ticket inputs', () => {
    render(<DepthOfMarket symbol="EURUSD" quote={null} volume={0.1} onMarket={vi.fn()} onPending={vi.fn()} />);
    expect(screen.getByText(/waiting for live feed/i)).toBeTruthy();
    expect((screen.getByLabelText(/volume \(lots\)/i) as HTMLInputElement).disabled).toBe(true);
  });

  it('toggles the tick chart and Time & Sales off', () => {
    render(<DepthOfMarket symbol="EURUSD" quote={quote} volume={0.1} onMarket={vi.fn()} onPending={vi.fn()} />);
    // Toolbar toggle + section heading both carry the label while visible.
    expect(screen.getAllByText('Time & Sales')).toHaveLength(2);
    fireEvent.click(screen.getByTitle(/show\/hide time & sales/i));
    expect(screen.getAllByText('Time & Sales')).toHaveLength(1);
  });
});
