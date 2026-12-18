import { describe, expect, it } from 'vitest';
import { formatPrice, formatQuoteAmount, formatSpread } from '../lib/quoteDisplay';

describe('quote display precision', () => {
  it('preserves meaningful micro-price and spread digits without floating-point noise', () => {
    const shib = {
      price: 0.000003157,
      bookAvailable: true,
      bidDiff: -5e-9,
      askDiff: -1e-9,
      spread: 3.999999999999877e-9,
    };
    expect(formatPrice('SHIBUSD', shib)).toBe('0.000003157');
    expect(formatSpread('SHIBUSD', shib)).toBe('0.000000004');
    expect(formatQuoteAmount(1e-15)).toBe('0.000000000000001');
  });

  it('accepts a real book when one side is exactly on the mid-price', () => {
    expect(formatSpread('PEPEUSD', {
      price: 0.000003754,
      bookAvailable: true,
      bidDiff: 0,
      askDiff: 1e-9,
      spread: 1.0000000000000751e-9,
    })).toBe('0.000000001');
  });

  it('keeps ordinary FX precision and never invents a book', () => {
    expect(formatSpread('EURUSD', {
      price: 1.0482,
      bookAvailable: true,
      bidDiff: -0.0001,
      askDiff: 0.0001,
      spread: 0.0002,
    })).toBe('0.0002');
    expect(formatSpread('EURUSD', {
      price: 1.0482,
      bookAvailable: false,
      bidDiff: 0,
      askDiff: 0,
      spread: 0,
    })).toBeNull();
    expect(formatSpread('EURUSD', {
      price: 1.0482,
      bookAvailable: true,
      spread: 0.0002,
    })).toBeNull();
  });
});
