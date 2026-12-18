import { describe, it, expect } from 'vitest';
import { quoteBook } from '../lib/quoteDisplay';

/** Regression coverage for the dashboard's price/book boundary. */
describe('order ticket quote derivation', () => {
  it('derives both sides from a real provider book', () => {
    const book = quoteBook({
      price: 1.0761,
      bookAvailable: true,
      bidDiff: -0.000043044,
      askDiff: 0.000043044,
      spread: 0.000086088,
    });
    expect(book.bid).toBeCloseTo(1.076056956, 8);
    expect(book.ask).toBeCloseTo(1.076143044, 8);
    expect(book.spread).toBeCloseTo(0.000086088, 8);
  });

  it('does not invent a bid or ask when only a price is published', () => {
    expect(quoteBook({ price: 1457.4, bookAvailable: false })).toEqual({ bid: null, ask: null, spread: null });
    expect(quoteBook({ price: 1457.4 })).toEqual({ bid: null, ask: null, spread: null });
  });

  it('uses a stored bid/ask only when the feed marks a book available', () => {
    const book = quoteBook({ price: 1.0761, bookAvailable: true, bid: 1.0759, ask: 1.0763 });
    expect(book.bid).toBe(1.0759);
    expect(book.ask).toBe(1.0763);
    expect(book.spread).toBeCloseTo(0.0004, 8);
    expect(quoteBook({ price: 1.0761, bid: 1.0759, ask: 1.0763 }).bid).toBeNull();
  });

  it('does not fall back to half a spread when offsets are missing', () => {
    expect(quoteBook({ price: 100, bookAvailable: true, spread: 0.2 })).toEqual({ bid: null, ask: null, spread: null });
  });
});
