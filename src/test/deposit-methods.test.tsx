import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import DepositPage from '../components/DepositPage';

/**
 * The deposit method list must be driven by the server.
 *
 * Before this, the page hardcoded six methods with invented limits and fees, so
 * it advertised funding routes the platform would not honour and disagreed with
 * the public /funds page. These tests pin the behaviour that replaced it:
 * nothing enabled means nothing offered, and submitting goes through the funding
 * verification workflow rather than the endpoint that always rejects deposits.
 */

const user = { id: 'u1', email: 'a@b.c', displayName: 'A' };
const noop = () => {};

function stubMethods(methods: unknown[], ok = true) {
  vi.stubGlobal('fetch', vi.fn(async (url: any) => {
    const u = String(url);
    if (u.includes('/api/payment-methods')) {
      return new Response(JSON.stringify(ok ? { success: true, methods } : { success: false, error: 'Payment configuration unavailable.' }),
        { status: ok ? 200 : 503, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
}

const renderDeposit = () => render(
  <DepositPage showToast={noop} user={user} formatCurrency={(a) => `$${a}`} displayCurrency="USD" />
);

/** Walks the account step, which sits before the method step. */
async function reachMethodStep() {
  const start = await screen.findByText(/Select Trading Account/i);
  expect(start).toBeTruthy();
  const picks = await screen.findAllByRole('button');
  const chosen = picks.find(b => /live|standard/i.test(b.textContent || ''));
  if (chosen) fireEvent.click(chosen);
  const next = (await screen.findAllByRole('button')).find(b => /continue/i.test(b.textContent || ''));
  if (next) fireEvent.click(next);
  await waitFor(() => expect(screen.getByText(/Select payment method/i)).toBeTruthy());
}

describe('deposit: payment method selection', () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('offers nothing and says so when every method is disabled', async () => {
    stubMethods([
      { id: 'crypto-btc', name: 'Crypto', type: 'crypto', active: false },
      { id: 'paypal', name: 'PayPal', type: 'wallet', active: false },
    ]);
    renderDeposit();
    await reachMethodStep();
    await waitFor(() => expect(screen.getByText(/No funding method is available yet/i)).toBeTruthy());
    // The invented card is gone for good.
    expect(screen.queryByText(/Credit \/ Debit Card/i)).toBeNull();
    expect(screen.queryByText(/Skrill/i)).toBeNull();
  });

  it('lists only the methods the server marks active', async () => {
    stubMethods([
      { id: 'crypto-usdt', name: 'Crypto', type: 'crypto', active: true, asset: 'USDT', network: 'TRON (TRC20)', walletAddress: 'TXaddr123', minAmount: 10 },
      { id: 'paypal', name: 'PayPal', type: 'wallet', active: false },
    ]);
    renderDeposit();
    await reachMethodStep();
    // The tile shows the coin's canonical ticker, not the admin's free-text label.
    await waitFor(() => expect(screen.getByText(/Tether \(USDT\)/)).toBeTruthy());
    expect(screen.queryByText('PayPal')).toBeNull();
    // The subtitle is built from server fields, not a hardcoded processing time.
    expect(screen.getByText(/USDT \(TRON \(TRC20\)\)/)).toBeTruthy();
    // And the coin carries its own brand mark, not the generic card glyph.
    const coinIcon = document.querySelector('img[src="/crypto-icons/usdt.svg"]');
    expect(coinIcon).toBeTruthy();
  });

  it('reports a load failure instead of showing a method list', async () => {
    stubMethods([], false);
    renderDeposit();
    await reachMethodStep();
    await waitFor(() => expect(screen.getByText(/no funds have been taken/i)).toBeTruthy());
    expect(screen.queryByText('Crypto')).toBeNull();
  });

  it('submits through the funding workflow, never the rejected transactions route', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: any) => {
      const u = String(url);
      calls.push(u);
      if (u.includes('/api/payment-methods')) {
        return new Response(JSON.stringify({ success: true, methods: [
          { id: 'crypto-usdt', name: 'Crypto', type: 'crypto', active: true, asset: 'USDT', walletAddress: 'TXaddr123' },
        ] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (u.includes('/api/funding/request')) {
        return new Response(JSON.stringify({ success: true, request: { id: 'DEP-ABC' } }),
          { status: 201, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    renderDeposit();
    await reachMethodStep();
    fireEvent.click(await screen.findByText(/Tether \(USDT\)/));

    const amount = await screen.findByPlaceholderText(/Enter amount/i);
    fireEvent.change(amount, { target: { value: '250' } });
    const cont = (await screen.findAllByRole('button')).find(b => /continue/i.test(b.textContent || ''));
    expect(cont).toBeTruthy();
    fireEvent.click(cont!);

    // Details step: the workflow requires proof, so it must block without it.
    await waitFor(() => expect(screen.getByText(/Send your transfer/i)).toBeTruthy());
    expect(screen.getByText('TXaddr123')).toBeTruthy();

    const hash = await screen.findByPlaceholderText(/0x…/i);
    fireEvent.change(hash, { target: { value: '0xdeadbeef' } });
    const review = (await screen.findAllByRole('button')).find(b => /review deposit/i.test(b.textContent || ''));
    fireEvent.click(review!);

    const confirm = await screen.findByRole('button', { name: /confirm deposit/i });
    fireEvent.click(confirm);

    await waitFor(() => expect(calls.some(c => c.includes('/api/funding/request'))).toBe(true));
    expect(calls.some(c => c.includes('/api/transactions/create'))).toBe(false);
  });
});
