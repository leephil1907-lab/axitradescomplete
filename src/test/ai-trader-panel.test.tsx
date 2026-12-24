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
    expect(screen.getByText(/Execution gated off/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Revoke MT5 authorization/i })).toBeTruthy();
    // Admin-owned settings are read-only here.
    expect(screen.getByText(/Risk per trade:/)).toBeTruthy();
    expect(screen.getByText(/Trend Following/)).toBeTruthy();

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
});
