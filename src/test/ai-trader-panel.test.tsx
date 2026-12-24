import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import AiTraderPanel from '../components/AiTraderPanel';

const FULL_STATUS = {
  success: true,
  providerConfigured: true,
  encryptionConfigured: true,
  executionEnabled: false,
  killSwitchActive: false,
  accounts: [
    {
      id: 'ai_1', platform: 'MT5', serverName: 'Broker-Demo', loginMasked: '••••3456',
      accountType: 'demo', status: 'connected', linked: true,
    },
  ],
  permissions: { MT5: { authorized: true } },
  riskProfile: { riskPerTradePct: 0.5, maxDailyLossPct: 2, maxDrawdownPct: 5, maxOpenPositions: 3 },
  strategies: [{ key: 'trend_following', title: 'Trend Following', version: 1, enabled: false }],
};

function stubFetch(payload: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => payload,
  })));
}

afterEach(() => vi.unstubAllGlobals());

describe('AiTraderPanel', () => {
  it('shows the linked account masked, the authorization state and the link form', async () => {
    stubFetch(FULL_STATUS);
    render(<AiTraderPanel showToast={() => {}} />);

    await waitFor(() => expect(screen.getByText(/Axi AI Trader/)).toBeTruthy());
    expect(screen.getByText(/••••3456/)).toBeTruthy();
    expect(screen.getByText(/Connected/)).toBeTruthy();
    expect(screen.getByText(/MetaApi cloud connected/)).toBeTruthy();
    expect(screen.getByText(/Auto-trading paused/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Revoke MT5 authorization/i })).toBeTruthy();
    // Admin-owned risk limits stay visible; the strategies write-up was
    // removed from the customer page (page slimming) and must not render.
    expect(screen.getByText(/Risk per trade:/)).toBeTruthy();
    expect(screen.queryByText(/Trend Following/)).toBeNull();

    const password = document.querySelector<HTMLInputElement>('#ai-password');
    expect(password?.type).toBe('password');
    expect(screen.getByRole('button', { name: /Link MT5 account & authorize/i })).toBeTruthy();
    // Credential material never renders.
    expect(document.body.textContent).not.toContain('credentials_encrypted');
  });

  it('renders the empty state without accounts', async () => {
    stubFetch({ ...FULL_STATUS, accounts: [], permissions: {} });
    render(<AiTraderPanel showToast={() => {}} />);
    await waitFor(() => expect(screen.getByText(/No platform authorized yet/)).toBeTruthy());
  });

  it('shows the latest strategy signals when the feed returns them', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
      const url = String(input);
      const payload = url.includes('/api/ai-trader/signals')
        ? {
            success: true,
            signals: [
              {
                id: 'ai_sig_1', strategyKey: 'trend_following', strategyVersion: 1, symbol: 'EURUSD',
                side: 'BUY', price: 1.0925, confidence: 0.87, stopLoss: 1.088, takeProfit: 1.099,
                status: 'approved', reason: 'Trend stack EMA3 > EMA5', createdAt: new Date().toISOString(),
              },
              {
                id: 'ai_sig_2', strategyKey: 'reversal', strategyVersion: 1, symbol: 'GBPUSD',
                side: 'SELL', price: 1.271, confidence: 0.4, stopLoss: null, takeProfit: null,
                status: 'rejected', reason: 'rejected: low quality', createdAt: new Date().toISOString(),
              },
            ],
          }
        : FULL_STATUS;
      return { ok: true, json: async () => payload };
    }));
    render(<AiTraderPanel showToast={() => {}} />);

    await waitFor(() => expect(screen.getByText('EURUSD')).toBeTruthy());
    expect(screen.getByText('GBPUSD')).toBeTruthy();
    expect(screen.getByText(/confidence 87%/)).toBeTruthy();
    expect(screen.getByText(/Stop-loss:/)).toBeTruthy();
    expect(screen.getByText('Approved')).toBeTruthy();
    expect(screen.getByText('Rejected')).toBeTruthy();
    expect(screen.getByText(/Trend stack EMA3/)).toBeTruthy();
  });

  it('shows strategy orders and synced performance when available', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
      const url = String(input);
      let payload: unknown = FULL_STATUS;
      if (url.includes('/api/ai-trader/orders')) {
        payload = {
          success: true,
          orders: [
            { id: 'o1', executionId: 'sigexec_s1_acc', symbol: 'EURUSD', side: 'BUY', volume: 0.1, status: 'submitted', strategyKey: 'trend_following', detail: '' },
            { id: 'o2', executionId: 'sigexec_s2_acc', symbol: 'GBPUSD', side: 'SELL', volume: 0, status: 'blocked', strategyKey: 'reversal', detail: 'Risk engine blocked: max_daily_loss_reached' },
          ],
        };
      } else if (url.includes('/api/ai-trader/performance')) {
        payload = {
          success: true,
          performance: [{ accountId: 'acc-1', day: '2026-12-24', balance: 10000, equity: 10025, realizedPnl: -250, floatingPnl: 5, drawdownPct: 1.2, openPositions: 1 }],
          openPositions: [{ id: 'p1', symbol: 'EURUSD', side: 'BUY', volume: 0.1, profit: 5 }],
        };
      } else if (url.includes('/api/ai-trader/signals')) {
        payload = { success: true, signals: [] };
      }
      return { ok: true, json: async () => payload };
    }));
    render(<AiTraderPanel showToast={() => {}} />);

    await waitFor(() => expect(screen.getByText(/AI Trader orders/)).toBeTruthy());
    expect(screen.getByText(/max_daily_loss_reached/)).toBeTruthy();
    expect(screen.getAllByText('submitted').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Realized today/)).toBeTruthy();
    expect(screen.getByText(/Open now: BUY EURUSD 0.1/)).toBeTruthy();
  });
});
