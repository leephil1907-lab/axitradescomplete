import { describe, expect, it } from 'vitest';
import {
  canonicalStripeRef,
  checkoutSessionIsPaid,
  isSupportedStripeCurrency,
  parseCatalogUsdLimit,
  stripeAmountToUsd,
  stripePaymentBelongsToUser,
  validateStripeDepositAmount,
} from './stripePayment';

describe('parseCatalogUsdLimit', () => {
  it('reads the numbers out of catalogue strings', () => {
    expect(parseCatalogUsdLimit('USD 5')).toBe(5);
    expect(parseCatalogUsdLimit('USD 100,000')).toBe(100000);
    expect(parseCatalogUsdLimit('USD 1,000,000')).toBe(1000000);
  });

  it('returns null for missing or non-numeric values', () => {
    expect(parseCatalogUsdLimit(undefined)).toBeNull();
    expect(parseCatalogUsdLimit('')).toBeNull();
    expect(parseCatalogUsdLimit('Unlimited')).toBeNull();
  });
});

describe('validateStripeDepositAmount', () => {
  it('accepts amounts inside the catalogue limits and returns exact cents', () => {
    expect(validateStripeDepositAmount(50)).toEqual({ ok: true, amount: 50, cents: 5000 });
    expect(validateStripeDepositAmount('123.456')).toEqual({ ok: true, amount: 123.46, cents: 12346 });
  });

  it('enforces the card minimum and maximum', () => {
    expect(validateStripeDepositAmount(4.99).ok).toBe(false);
    expect(validateStripeDepositAmount(4.99).error).toContain('minimum');
    expect(validateStripeDepositAmount(5).ok).toBe(true);
    expect(validateStripeDepositAmount(100000).ok).toBe(true);
    expect(validateStripeDepositAmount(100000.01).ok).toBe(false);
    expect(validateStripeDepositAmount(100000.01).error).toContain('maximum');
  });

  it('honours limits passed from the catalogue row', () => {
    const limits = { minUsd: 10, maxUsd: 500 };
    expect(validateStripeDepositAmount(9, limits).ok).toBe(false);
    expect(validateStripeDepositAmount(10, limits).ok).toBe(true);
    expect(validateStripeDepositAmount(501, limits).ok).toBe(false);
  });

  it('rejects amounts that are not positive numbers', () => {
    for (const bad of [0, -5, NaN, 'abc', null, undefined, '']) {
      const result = validateStripeDepositAmount(bad);
      expect(result.ok).toBe(false);
      expect(result.error).toContain('Invalid deposit amount');
    }
  });
});

describe('currency handling', () => {
  it('accepts USD only', () => {
    expect(isSupportedStripeCurrency('usd')).toBe(true);
    expect(isSupportedStripeCurrency('USD')).toBe(true);
    expect(isSupportedStripeCurrency('eur')).toBe(false);
    expect(isSupportedStripeCurrency('')).toBe(false);
    expect(isSupportedStripeCurrency(undefined)).toBe(false);
  });

  it('converts Stripe minor units to USD', () => {
    expect(stripeAmountToUsd(5000)).toBe(50);
    expect(stripeAmountToUsd(1234)).toBe(12.34);
    expect(stripeAmountToUsd(0)).toBe(0);
    expect(stripeAmountToUsd(-100)).toBe(0);
  });
});

describe('canonicalStripeRef', () => {
  it('derives one reference per charge from the PaymentIntent id', () => {
    expect(canonicalStripeRef('pi_3AbCdEfGh12345678', 'cs_test_whatever')).toBe('STRIPE-PI-12345678');
    expect(canonicalStripeRef('pi_3AbCdEfGh12345678', null)).toBe('STRIPE-PI-12345678');
  });

  it('falls back to the Checkout session id when there is no PaymentIntent yet', () => {
    expect(canonicalStripeRef(null, 'cs_test_a1b2c3d4e5')).toBe('STRIPE-CS-B2C3D4E5');
    expect(canonicalStripeRef('', 'cs_test_ZZZZZZZZ')).toBe('STRIPE-CS-ZZZZZZZZ');
  });

  it('returns null when neither id is present', () => {
    expect(canonicalStripeRef('', '')).toBeNull();
    expect(canonicalStripeRef(undefined, undefined)).toBeNull();
  });
});

describe('stripePaymentBelongsToUser', () => {
  it('matches the Axi user id recorded in metadata', () => {
    expect(stripePaymentBelongsToUser('user-123', 'user-123')).toBe(true);
  });

  it('matches a legacy metadata value stored as the email', () => {
    expect(stripePaymentBelongsToUser('Trader@Example.com', 'user-123', 'trader@example.com')).toBe(true);
  });

  it('rejects another account', () => {
    expect(stripePaymentBelongsToUser('user-999', 'user-123', 'trader@example.com')).toBe(false);
  });

  it('rejects a payment with no owner recorded', () => {
    expect(stripePaymentBelongsToUser('', 'user-123', 'trader@example.com')).toBe(false);
    expect(stripePaymentBelongsToUser(undefined, 'user-123')).toBe(false);
  });

  it('rejects when the session has no identity', () => {
    expect(stripePaymentBelongsToUser('user-123', '', '')).toBe(false);
  });
});

describe('checkoutSessionIsPaid', () => {
  it('is true only for paid sessions', () => {
    expect(checkoutSessionIsPaid({ payment_status: 'paid' })).toBe(true);
    expect(checkoutSessionIsPaid({ payment_status: 'PAID' })).toBe(true);
  });

  it('is false for unpaid / delayed payment sessions', () => {
    expect(checkoutSessionIsPaid({ payment_status: 'unpaid' })).toBe(false);
    expect(checkoutSessionIsPaid({ payment_status: 'no_payment_required' })).toBe(false);
    expect(checkoutSessionIsPaid(null)).toBe(false);
  });
});
