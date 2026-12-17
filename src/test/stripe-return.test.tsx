import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, waitFor, screen } from '@testing-library/react';
import FundsView from '../components/FundsView';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Card-deposit return handling.
 *
 * Stripe sends the browser back to the Funds page with either
 *   ?deposit_success=true&session_id=cs_...        (hosted Checkout)
 * or
 *   ?payment_intent_result=true&payment_intent=pi_... (inline PaymentElement 3DS)
 * The page must ask the server to verify the payment, record the result in the
 * transaction list, tell the customer the balance is not credited yet, and
 * strip the parameters from the URL so a refresh cannot replay the request.
 */

const user = { id: 'u1', email: 'trader@example.com', displayName: 'Trader' };
const noop = () => {};

function renderFunds(overrides: Partial<Parameters<typeof FundsView>[0]> = {}) {
  const addTransaction = vi.fn();
  const showToast = vi.fn();
  render(
    <FundsView
      balance={0}
      setBalance={noop as any}
      liveBalance={0}
      setLiveBalance={noop as any}
      showToast={showToast}
      transactions={[]}
      setTransactions={noop as any}
      addTransaction={addTransaction}
      setView={noop as any}
      displayCurrency="USD"
      setDisplayCurrency={noop as any}
      formatCurrency={(a) => `$${a}`}
      convertFromUSD={(a) => a}
      user={user}
      {...overrides}
    />
  );
  return { addTransaction, showToast };
}

function stubFetch(verifyResponse: any, status = 200) {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (input: any, init?: any) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/api/stripe/verify-deposit')) {
      return new Response(JSON.stringify(verifyResponse), { status, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/api/payment-methods')) {
      return new Response(JSON.stringify({ success: true, methods: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

describe('Stripe Checkout return (?deposit_success&session_id)', () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('verifies the session with the server, records a pending deposit and cleans the URL', async () => {
    window.history.pushState({}, '', '/funds?deposit_success=true&amount=250&session_id=cs_test_abc123');
    const { fetchMock, calls } = stubFetch({
      verified: true,
      amount: 250,
      status: 'succeeded',
      refCode: 'STRIPE-PI-12345678',
    });
    const { addTransaction, showToast } = renderFunds();

    await waitFor(() => expect(addTransaction).toHaveBeenCalled());
    const verifyCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/stripe/verify-deposit'));
    expect(verifyCall).toBeTruthy();
    expect(JSON.parse(String(verifyCall![1].body))).toMatchObject({ sessionId: 'cs_test_abc123', paymentIntentId: '' });

    const tx = addTransaction.mock.calls[0][0];
    expect(tx).toMatchObject({
      type: 'Deposit',
      amount: 250,
      status: 'Payment Received — Awaiting Admin Credit',
      refCode: 'STRIPE-PI-12345678',
    });
    expect(showToast.mock.calls[0][0]).toMatch(/queued for administrator review/i);
    expect(showToast.mock.calls[0][1]).toBe('success');
    expect(window.location.search).toBe('');
    expect(window.location.pathname).toBe('/funds');
    // No duplicate verification request.
    expect(calls.filter((c) => c.includes('/api/stripe/verify-deposit'))).toHaveLength(1);
  });

  it('shows the server error and records nothing when verification is rejected', async () => {
    window.history.pushState({}, '', '/funds?deposit_success=true&session_id=cs_test_other');
    stubFetch({ verified: false, error: 'This payment does not belong to the signed-in account.' }, 403);
    const { addTransaction, showToast } = renderFunds();

    await waitFor(() => expect(showToast).toHaveBeenCalled());
    expect(addTransaction).not.toHaveBeenCalled();
    expect(showToast.mock.calls[0][0]).toMatch(/does not belong to the signed-in account/);
    expect(showToast.mock.calls[0][1]).toBe('error');
    expect(window.location.search).toBe('');
  });
});

describe('Stripe PaymentElement return (?payment_intent_result&payment_intent)', () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('verifies the PaymentIntent and queues it for review', async () => {
    window.history.pushState({}, '', '/funds?payment_intent_result=true&payment_intent=pi_3AbCdEfGh12345678');
    const { fetchMock } = stubFetch({
      verified: true,
      amount: 75,
      status: 'succeeded',
      refCode: 'STRIPE-PI-12345678',
    });
    const { addTransaction } = renderFunds();

    await waitFor(() => expect(addTransaction).toHaveBeenCalled());
    const verifyCall = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/stripe/verify-deposit'));
    expect(JSON.parse(String(verifyCall![1].body))).toMatchObject({ paymentIntentId: 'pi_3AbCdEfGh12345678', sessionId: '' });
    expect(addTransaction.mock.calls[0][0]).toMatchObject({ amount: 75, refCode: 'STRIPE-PI-12345678' });
    expect(window.location.search).toBe('');
  });

  it('treats an unconfirmed payment as pending rather than an error', async () => {
    window.history.pushState({}, '', '/funds?payment_intent_result=true&payment_intent=pi_processing');
    stubFetch({ verified: false, status: 'pending', amount: 0, refCode: 'STRIPE-123456' });
    const { addTransaction, showToast } = renderFunds();

    await waitFor(() => expect(showToast).toHaveBeenCalled());
    expect(addTransaction).not.toHaveBeenCalled();
    expect(showToast.mock.calls[0][0]).toMatch(/still being confirmed by Stripe/i);
    expect(showToast.mock.calls[0][1]).toBe('info');
  });
});

describe('cancelled checkout and ordinary visits', () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('reports a cancelled session without calling verify-deposit', async () => {
    window.history.pushState({}, '', '/funds?deposit_cancelled=true');
    const { fetchMock } = stubFetch({ verified: false });
    const { showToast } = renderFunds();

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Card deposit session was cancelled.', 'info'));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/stripe/verify-deposit'))).toBe(false);
    expect(window.location.search).toBe('');
  });

  it('does not call verify-deposit on a plain /funds visit', async () => {
    window.history.pushState({}, '', '/funds');
    const { fetchMock } = stubFetch({ verified: false });
    renderFunds();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/stripe/verify-deposit'))).toBe(false);
  });
});

/**
 * Source-level guarantees for the server endpoints the return handler calls.
 * These pin the security properties that are easy to regress in a single-file
 * Express app (the repo's existing test convention uses the same approach).
 */
describe('server-side Stripe gates', () => {
  const server = readFileSync(resolve(process.cwd(), 'server.ts'), 'utf8');

  it('builds Checkout return URLs from APP_URL, never the Referer header', () => {
    expect(server).not.toContain("req.headers.referer || 'http://localhost:3000/'");
    const createCs = server.slice(server.indexOf("app.post('/api/stripe/create-checkout-session'"), server.indexOf('// Verify completed Stripe deposit endpoint'));
    expect(createCs).toContain("let appUrl = String(process.env.APP_URL || '').trim().replace(/\\/+$/, '');");
    // Production refuses to guess an origin; local dev falls back to localhost.
    expect(createCs).toContain("res.status(503).json({ error: 'Card deposits are not available right now. Please contact support.' })");
    expect(createCs).toContain('appUrl = `http://localhost:${process.env.PORT || 3000}`;');
    expect(createCs).toContain('const baseUrl = `${appUrl}/funds`;');
    expect(createCs).not.toContain('req.headers.referer');
    expect(createCs).not.toContain('localhost:3000');
  });

  it('validates the deposit amount server-side and forces USD on both create routes', () => {
    const createPi = server.slice(server.indexOf("app.post('/api/stripe/create-payment-intent'"));
    const createCs = server.slice(server.indexOf("app.post('/api/stripe/create-checkout-session'"));
    expect(createPi).toContain('validateStripeDepositAmount(amount, await cardDepositLimits())');
    expect(createPi).toContain("currency: 'usd'");
    expect(createCs).toContain('validateStripeDepositAmount(amount, await cardDepositLimits())');
    expect(createCs).toContain("currency: 'usd'");
    // The old client-trusted parseFloat amount must not be used for charging.
    expect(createPi).not.toContain('amount: Math.round(numAmount * 100)');
    expect(createCs).not.toContain('unit_amount: Math.round(numAmount * 100)');
  });

  it('uses the persisted Admin card limits as the server-side source of truth', () => {
    expect(server).toContain('async function cardDepositLimits()');
    expect(server).toContain('const rows = await dbPaymentMethods();');
    expect(server).toContain('parseCatalogUsdLimit(card.minDeposit)');
    expect(server).toContain('parseCatalogUsdLimit(card.maxDeposit)');
    expect(server).toContain("...(entry.id === 'card' ? {");
    expect(server).toContain('minDeposit: parseCatalogUsdLimit(st.minDeposit) ?? parseCatalogUsdLimit(entry.minDeposit) ?? 5');
    expect(server).toContain('maxDeposit: parseCatalogUsdLimit(st.maxDeposit) ?? parseCatalogUsdLimit(entry.maxDeposit) ?? 100000');
  });

  it('checks payment ownership before recording a deposit or returning a PaymentIntent', () => {
    const verify = server.slice(server.indexOf("app.post('/api/stripe/verify-deposit'"), server.indexOf("app.get('/api/stripe/status'"));
    expect(verify).toContain('stripePaymentBelongsToUser(session.metadata?.userId, userId, userEmail)');
    expect(verify).toContain('stripePaymentBelongsToUser(pi.metadata?.userId, userId, userEmail)');
    expect(verify).toContain('if (ownerMismatch)');
    expect(verify).toContain("res.status(403)");

    const piRoute = server.slice(server.indexOf("app.get('/api/stripe/payment-intent/:id'"));
    expect(piRoute).toContain('stripePaymentBelongsToUser(paymentIntent.metadata?.userId, userId, userEmail)');
    expect(piRoute).toContain('res.status(403)');
  });

  it('derives one canonical ref per charge and only alerts when a row was created', () => {
    expect(server).toContain('canonicalStripeRef(paymentIntent.id, null)');
    expect(server).toContain('canonicalStripeRef(session.payment_intent as string, session.id)');
    expect(server).toContain('if (!checkoutSessionIsPaid(session))');
    expect(server).toContain('if (!created) {');
    expect(server).toContain('await dbFindUser(piUserId)');
    expect(server).toContain("case 'checkout.session.async_payment_succeeded':");
    const pg = readFileSync(resolve(process.cwd(), 'server/postgres.ts'), 'utf8');
    expect(pg).toContain('ON CONFLICT(id) DO NOTHING RETURNING id');
    expect(pg).toContain('return Number(result.rowCount||0)>0;');
  });

  it('asks Stripe to retry when a paid event cannot be persisted', () => {
    // A DB failure during webhook processing must not be acknowledged with 200:
    // Stripe would mark the delivery done and the paid deposit would be lost.
    expect(server).toContain('return res.status(500).send(\'Stripe event could not be persisted. Retry delivery.\');');
    const helper = server.slice(server.indexOf('const recordPaymentForAdmin'), server.indexOf('switch (event.type)'));
    expect(helper).not.toContain(".catch((error: any) => { console.warn('[Axi] webhook funding record could not be written to PostgreSQL:'");
    // verify-deposit reports an honest not-yet-queued state rather than success.
    expect(server).toContain("return res.status(503).json({\n          verified: true,\n          amount: verifiedAmount,\n          status: 'pending_review',");
  });

  it('never leaks raw Stripe error text to the browser', () => {
    // Scope to the Stripe routes (the monolith has unrelated handlers).
    const stripeRoutes = server.slice(server.indexOf("app.post('/api/stripe/create-payment-intent'"), server.indexOf("app.post('/api/contact'"));
    expect(stripeRoutes).not.toContain('error: err.message');
    expect(stripeRoutes).not.toContain('error: error.message');
    expect(server).toContain("error: 'Stripe could not start the card payment. No charge was made.'");
    expect(server).toContain("error: 'Stripe could not create the funding session. No payment was taken.'");
    expect(server).toContain("error: 'The payment status could not be checked with Stripe.'");
  });

  it('uses idempotency keys so a retried deposit reference cannot double-charge', () => {
    expect(server).toContain('axi-payment-intent-${userId}-${safeDepositId}');
    expect(server).toContain('axi-checkout-card-v2-${userId}-${safeDepositId}');
  });

  it('creates a card-only Checkout session and does not retry with changed parameters under one idempotency key', () => {
    const createCs = server.slice(server.indexOf("app.post('/api/stripe/create-checkout-session'"), server.indexOf('// Verify completed Stripe deposit endpoint'));
    expect(createCs).toContain("payment_method_types: ['card']");
    expect(createCs).not.toContain("payment_method_types: ['card', 'link', 'us_bank_account']");
    expect(createCs).not.toContain("payment_method_types: ['card', 'link']");
    expect(createCs).not.toContain('Fallback to standard Stripe');
    expect(createCs).toContain('requestId: error?.requestId || null');
    expect(createCs).toContain("message: String(error?.message || error).slice(0, 500)");
  });

  it('exposes the publishable key at runtime from /api/payment-methods', () => {
    expect(server).toContain('stripePublishableKey:getStripePublishableKey() || null');
    expect(server).toContain('process.env.VITE_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLISHABLE_KEY');
  });
});
