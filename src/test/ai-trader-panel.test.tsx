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
});
