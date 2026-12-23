import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import TradingBotView from '../components/TradingBotView';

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
});
