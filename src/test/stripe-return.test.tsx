import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Stripe is disconnected from AxiTrades funding', () => {
  const server = readFileSync(resolve(process.cwd(), 'server.ts'), 'utf8');

  it('rejects Stripe webhooks without recording customer funding', () => {
    const webhook = server.slice(
      server.indexOf("app.post('/api/stripe/webhook'"),
      server.indexOf('// Parse JSON and reject cross-site mutations')
    );
    expect(webhook).toContain("res.status(410)");
    expect(webhook).toContain("Card payments are disabled.");
    expect(webhook).not.toContain('dbCreateFunding');
    expect(webhook).not.toContain('notifyTelegram');
  });

  it('blocks all legacy Stripe create, verify and status API routes', () => {
    expect(server).toContain("app.use('/api/stripe', (_req, res) => res.status(410)");
  });

  it('has no legacy Stripe funding routes left to re-enable', () => {
    // Card payments are a standalone RECEIVER only. The automated funding
    // routes must stay deleted (not merely shadowed by the 410 guard), while
    // the receiver routes remain registered.
    expect(server).not.toContain("app.post('/api/stripe/create-payment-intent'");
    expect(server).not.toContain("app.post('/api/stripe/create-checkout-session'");
    expect(server).not.toContain("app.post('/api/stripe/verify-deposit'");
    expect(server).not.toContain("app.get('/api/stripe/status'");
    expect(server).not.toContain("app.post('/api/stripe/webhook/ping'");
    expect(server).not.toContain("app.post('/api/stripe/webhook/toggle-disconnect'");
    expect(server).not.toContain("app.get('/api/stripe/payment-intent/:id'");
    expect(server).not.toContain('validateStripeDepositAmount');
    expect(server).toContain('registerStandaloneServiceRoutes(app)');
    expect(server).toContain('registerStandaloneServiceWebhook(app, express)');
  });

  it('does not publish the card method or a browser publishable key', () => {
    expect(server).toContain("if (entry.category === 'card') continue;");
    expect(server).toContain('stripePublishableKey:null');
    expect(server).toContain('return false;');
  });

  it('does not route Stripe events into funding records or admin credits', () => {
    const webhook = server.slice(
      server.indexOf("app.post('/api/stripe/webhook'"),
      server.indexOf('// Parse JSON and reject cross-site mutations')
    );
    expect(webhook).not.toContain('dbCreateFunding');
    expect(webhook).not.toContain('dbAdjustBalance');
    expect(webhook).not.toContain('pendingDeposits.json');
  });
});
