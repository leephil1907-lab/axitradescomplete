import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The Stripe card tile used to exist on the Funds page only while
 * /api/service-payments/config reported `enabled: true` — and production
 * shipped with STRIPE_SERVICE_PAYMENTS_ENABLED=false, so customers never saw
 * the card method at all, even after the receiver/webhook flow was fixed.
 *
 * The tile is now always listed (it is the operator's chosen card route);
 * while the server has not enabled it, the tile and form say "temporarily
 * unavailable" and submit stays disabled. A completed payment still only
 * queues Funding Review for manual admin credit — nothing auto-credits.
 */

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('the card payment method is visible on FundsView', () => {
  const funds = read('src/components/FundsView.tsx');

  it('always lists the Stripe Card Payment tile instead of gating it on the server flag', () => {
    expect(funds).toContain("id: 'stripe_card'");
    expect(funds).toContain("name: 'Stripe Card Payment'");
    expect(funds).not.toContain("...(stripePricing.enabled ? ['stripe_card'] : [])");
    expect(funds).not.toContain('...(stripePricing.enabled\n');
  });

  it('keeps stripe_card selectable', () => {
    expect(funds).toContain("      'stripe_card',");
  });

  it('labels the tile honestly while the server has not enabled card payments', () => {
    expect(funds).toContain("processingTime: stripePricing.enabled ? 'Secure checkout' : 'Temporarily unavailable'");
    expect(funds).toContain('Card payments are not open yet. Please choose another payment method or contact support.');
    expect(funds).toContain('Card payments temporarily unavailable');
  });

  it('does not let a customer start checkout while disabled', () => {
    expect(funds).toContain('disabled={isProcessingDeposit || !stripePricing.enabled}');
    expect(funds).toContain("if (!stripePricing.enabled) { setStripePaymentError('Card payments are temporarily unavailable.");
  });

  it('polls the service-payment config so enabling the server switch appears without a reload', () => {
    expect(funds).toContain("fetch('/api/service-payments/config'");
    expect(funds).toContain('loaded: true');
    expect(funds).toContain('window.setInterval(() => { void load(); }, 7000)');
    expect(funds).toContain('Checking card payment availability…');
  });

  it('still describes the receiver-only, manually credited arrangement', () => {
    expect(funds).toContain('It does not automatically fund or credit an MT4/MT5 or AxiTrades trading balance.');
    expect(funds).toContain('any account credit is made manually by an administrator after confirmation.');
    expect(funds).toContain('AxiTrades does not automatically add it to a trading account; any separate account credit is handled manually after the payment is confirmed.');
  });
});

describe('production deployment enables the receiver switch', () => {
  it('render.yaml turns STRIPE_SERVICE_PAYMENTS_ENABLED on (keys stay sync:false secrets)', () => {
    const yaml = read('render.yaml');
    expect(yaml).toMatch(/- key: STRIPE_SERVICE_PAYMENTS_ENABLED\s*\n\s*value: "true"/);
    // The name/description/min/max the ready-check needs are pinned in the blueprint.
    expect(yaml).toContain('- key: STRIPE_SERVICE_NAME');
    expect(yaml).toContain('- key: STRIPE_SERVICE_DESCRIPTION');
    expect(yaml).toContain('- key: STRIPE_SECRET_KEY');
    expect(yaml).toContain('- key: STRIPE_WEBHOOK_SECRET');
  });
});
