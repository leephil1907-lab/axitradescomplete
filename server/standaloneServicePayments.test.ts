import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerStandaloneServiceRoutes } from './standaloneServicePayments';

/**
 * Standalone card payments are a RECEIVER only: AxiTrades collects a service
 * payment through Stripe, records an order in axi_service_payment_orders and
 * notifies the administrator. One-time payments may queue a funding record in
 * 'Awaiting Admin Credit' for manual administrator approval, but nothing here
 * may change any user/wallet balance automatically.
 */

const ENV_KEYS = [
  'STRIPE_SERVICE_PAYMENTS_ENABLED',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_SERVICE_NAME',
  'STRIPE_SERVICE_DESCRIPTION',
  'STRIPE_SERVICE_MIN_AMOUNT_USD',
  'STRIPE_SERVICE_MAX_AMOUNT_USD',
  'STRIPE_SUBSCRIPTION_MONTHLY_USD',
  'STRIPE_SUBSCRIPTION_ANNUAL_USD',
] as const;

let savedEnv: Record<string, string | undefined>;

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

type Handler = (req: any, res: any) => any;

function collectRoutes() {
  const gets = new Map<string, Handler>();
  const posts = new Map<string, Handler>();
  const app = {
    get: (path: string, handler: Handler) => gets.set(path, handler),
    post: (path: string, ...handlers: Handler[]) => posts.set(path, handlers[handlers.length - 1]),
  };
  registerStandaloneServiceRoutes(app as any);
  return { gets, posts };
}

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    headers: {} as Record<string, string>,
    setHeader(name: string, value: string) { this.headers[name] = value; return this; },
    status(code: number) { this.statusCode = code; return this; },
    json(payload: unknown) { this.body = payload; return this; },
    send(payload: unknown) { this.body = payload; return this; },
    type() { return this; },
  };
  return res;
}

describe('standalone card payments are receiver-only and disabled by default', () => {
  it('reports disabled in the public config when no environment is set', async () => {
    const { gets } = collectRoutes();
    const handler = gets.get('/api/service-payments/config');
    expect(handler).toBeTruthy();
    const res = mockRes();
    await handler!({ query: {} }, res);
    expect(res.body).toMatchObject({ enabled: false, minAmountUsd: 10, maxAmountUsd: 5000, monthlyUsd: null, annualUsd: null });
  });

  it('refuses one-time checkout while disabled, before touching any database', async () => {
    const { posts } = collectRoutes();
    const handler = posts.get('/api/service-payments/checkout');
    expect(handler).toBeTruthy();
    const res = mockRes();
    await handler!({ body: { email: 'buyer@example.com', amount: 100 } }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ error: 'Standalone card payments are not enabled.' });
  });

  it('refuses subscription checkout while disabled', async () => {
    const { posts } = collectRoutes();
    const handler = posts.get('/api/service-payments/subscription');
    expect(handler).toBeTruthy();
    const res = mockRes();
    await handler!({ body: { email: 'buyer@example.com', interval: 'month' } }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ error: 'Standalone card payments are not enabled.' });
  });

  it('stays disabled when the flag is on but Stripe credentials are missing', async () => {
    process.env.STRIPE_SERVICE_PAYMENTS_ENABLED = 'true';
    const { gets, posts } = collectRoutes();
    const configRes = mockRes();
    await gets.get('/api/service-payments/config')!({ query: {} }, configRes);
    expect(configRes.body.enabled).toBe(false);

    const checkoutRes = mockRes();
    await posts.get('/api/service-payments/checkout')!({ body: { email: 'buyer@example.com', amount: 100 } }, checkoutRes);
    expect(checkoutRes.statusCode).toBe(503);
  });

  it('reports enabled when the flag is on and Stripe is fully ready', async () => {
    process.env.STRIPE_SERVICE_PAYMENTS_ENABLED = 'true';
    process.env.STRIPE_SECRET_KEY = 'sk_test_example';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_example';
    process.env.STRIPE_SERVICE_NAME = 'Online trading software platform';
    process.env.STRIPE_SERVICE_DESCRIPTION = 'Access to the AxiTrades online trading software platform.';
    const { gets } = collectRoutes();
    const res = mockRes();
    await gets.get('/api/service-payments/config')!({ query: {} }, res);
    expect(res.body).toMatchObject({ enabled: true, minAmountUsd: 10, maxAmountUsd: 5000 });
  });

  it('never credits trading balances; one-time payments only queue manual admin review', () => {
    const source = readFileSync(resolve(process.cwd(), 'server/standaloneServicePayments.ts'), 'utf8');
    // Orders live in their own receiver-side table…
    expect(source).toContain('axi_service_payment_orders');
    expect(source).toContain('paymentPurpose: \'standalone_service\'');
    // …and nothing in this module can credit a user, a wallet or a funding record.
    // One-time payments queue a funding record for MANUAL admin credit only…
    expect(source).toContain('axi_funding_records');
    expect(source).toContain("'Awaiting Admin Credit'");
    // …and nothing in this module can itself credit a user or wallet balance.
    expect(source).not.toContain('dbAdjustBalance');
    expect(source).not.toContain('dbCreateFunding');
    expect(source).not.toContain('UPDATE axi_users');
    expect(source).not.toContain('balance =');
  });
});
