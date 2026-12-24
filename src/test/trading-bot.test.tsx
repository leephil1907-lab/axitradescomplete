import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TradingBotView from '../components/TradingBotView';
import type { MarketQuote } from '../types';

const noop = () => {};

describe('TradingBotView', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({ success: false, error: 'Trading bot is unavailable right now. No bot trades were placed.' }),
    })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows a sign-in prompt when signed out, without calling the bot API', () => {
    render(<TradingBotView showToast={noop} setView={noop} user={null} />);
    expect(screen.getByText(/Sign in to use the trading bot/i)).toBeTruthy();
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it('shows the honest unavailable state when the bot API is down', async () => {
    render(
      <TradingBotView
        showToast={noop}
        setView={noop}
        user={{ id: 'u1', email: 'trader@example.com', displayName: 'Trader', kycStatus: 'VERIFIED', createdAt: '' }}
      />,
    );
    await waitFor(() => expect(screen.getByText(/Trading bot unavailable/i)).toBeTruthy());
    expect(screen.getByText(/No bot trades were placed/i)).toBeTruthy();
  });

  it('shows a modern session bar, trending prices and analytics, and lets trending rows set the instrument', async () => {
    const config = {
      enabled: false, mode: 'demo', strategy: 'momentum', symbol: 'EURUSD', volume: 0.1, leverage: 10,
      moveThresholdPct: 0.2, stopLossPct: 1, takeProfitPct: 2, maxOpenPositions: 2, maxTradesPerDay: 10,
      cooldownMinutes: 5, riskPerTradePct: 0, maxDailyLossPct: 2, maxDrawdownPct: 0, trailingStopPct: 0,
    };
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        config,
        status: {
          enabled: false, killSwitchActive: false, liveBlocked: false, accountFound: true,
          openPositions: [], openPositionCount: 0, botTradesToday: 1, lastBotOpenAt: null,
          accountBalance: 100000, peakBalance: 100000, botDailyRealizedPnl: 12.5,
        },
        decisions: [
          { id: 'BOT-1', symbol: 'EURUSD', action: 'open', side: 'BUY', price: 1.0852, reason: 'Momentum trigger.', tradeId: 'T1', executionStatus: 201, createdAt: new Date().toISOString() },
          { id: 'BOT-2', symbol: 'EURUSD', action: 'skip', side: null, price: 1.085, reason: 'Move below threshold.', tradeId: null, executionStatus: null, createdAt: new Date().toISOString() },
        ],
      }),
    })));
    const quote = (overrides: Partial<MarketQuote>): MarketQuote => ({
      symbol: 'EURUSD', name: 'Euro / US Dollar', category: 'Forex', price: 1.0852, change: 0.42,
      changeAvailable: true, bidDiff: 0, askDiff: 0, spread: 0, history: [1.08, 1.082, 1.0852],
      status: 'live', ...overrides,
    });
    render(
      <TradingBotView
        showToast={noop}
        setView={noop}
        user={{ id: 'u1', email: 'trader@example.com', displayName: 'Trader', kycStatus: 'VERIFIED', createdAt: '' }}
        quotes={{
          EURUSD: quote({}),
          BTCUSD: quote({ symbol: 'BTCUSD', name: 'Bitcoin CFD', category: 'Crypto', price: 97420, change: -2.1, history: [99000, 98000, 97420] }),
          XAUUSD: quote({ symbol: 'XAUUSD', name: 'Gold', category: 'Commodities', price: 2650.4, change: 0.1, history: [2648, 2650, 2650.4] }),
        }}
      />,
    );

    // Session bar + honest stopped state.
    expect(await screen.findByText(/Settings are saved, but the bot is stopped/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Start bot/ })).toBeTruthy();

    // Trending prices from the live feed, biggest mover first.
    expect(screen.getByText('Trending now')).toBeTruthy();
    const trendingItems = screen.getAllByRole('button', { name: /Toggle as bot pair/ });
    expect(trendingItems.length).toBeGreaterThanOrEqual(3);
    expect(trendingItems[0].getAttribute('aria-label')).toContain('BTCUSD');

    // Tapping a trending row adds it to the bot's watched pairs (chips).
    fireEvent.click(trendingItems[0]);
    expect(screen.getByRole('button', { name: 'Stop watching BTCUSD' })).toBeTruthy();

    // Session analytics from the decisions log.
    expect(screen.getByText('Session analytics')).toBeTruthy();
    expect(screen.getByText('Trades opened')).toBeTruthy();
    expect(screen.getAllByText(/\+12\.50/).length).toBeGreaterThan(0);
  });
});
