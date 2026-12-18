import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import App from '../App';

/**
 * Money-surface guarantees from client feedback:
 *  - no balances / deposits / trading for logged-out visitors
 *  - the order ticket's Market / Limit / Stop tabs are all selectable
 */

describe('authentication gates on money surfaces', () => {
  it('blocks the trading dashboard when logged out', () => {
    window.history.pushState({}, '', '/dashboard');
    render(<App />);
    expect(screen.getByText('Log in to continue')).toBeTruthy();
    expect(screen.queryByText('Trading workspace')).toBeNull();
    cleanup();
  });

  it('blocks the deposit flow when logged out', () => {
    window.history.pushState({}, '', '/deposit');
    render(<App />);
    expect(screen.getByText('Log in to continue')).toBeTruthy();
    // The fake instant-success screen must never render for guests.
    expect(screen.queryByText(/Deposit Successful/i)).toBeNull();
    expect(screen.queryByText(/60332182/)).toBeNull();
    cleanup();
  });

  // /funds is now the public "Deposits and Withdrawals" page, so it is expected
  // to render for a visitor. What must still be gated is the funding workspace
  // itself and anything that shows a balance.
  it('shows the public funding page but not the funding workspace when logged out', () => {
    window.history.pushState({}, '', '/funds');
    render(<App />);
    expect(screen.getByText(/Deposits and Withdrawals/)).toBeTruthy();
    expect(screen.queryByText('Log in to continue')).toBeNull();
    cleanup();
  });

  it('blocks the funding workspace when logged out', () => {
    window.history.pushState({}, '', '/deposit');
    render(<App />);
    expect(screen.getByText('Log in to continue')).toBeTruthy();
    cleanup();
  });

  it('blocks account settings when logged out', () => {
    window.history.pushState({}, '', '/settings');
    render(<App />);
    expect(screen.getByText('Log in to continue')).toBeTruthy();
    cleanup();
  });
});

describe('order ticket entry types', () => {
  it('Market, Limit and Stop are all selectable with a price field for pending types', async () => {
    window.history.pushState({}, '', '/trading');
    render(<App />);

    // MarketsView clears its skeleton on a 0ms timer — wait for the ticket.
    const limit = await screen.findByRole('button', { name: 'Limit' }, { timeout: 3000 });
    fireEvent.click(limit);
    expect(limit.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Limit price')).toBeTruthy();

    const stop = screen.getByRole('button', { name: 'Stop' });
    fireEvent.click(stop);
    expect(stop.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Stop price')).toBeTruthy();

    const market = screen.getByRole('button', { name: 'Market' });
    fireEvent.click(market);
    expect(market.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByLabelText('Limit price')).toBeNull();
    cleanup();
  });
});
