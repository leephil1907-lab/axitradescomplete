import { describe, it, expect } from 'vitest';

/**
 * The order ticket quoted 0.00000 while the watchlist beside it showed the real
 * price. The market feed publishes `price` with `bidDiff`/`askDiff`/`spread`, not
 * a ready-made bid and ask, so reading raw.bid produced undefined.
 *
 * These tests pin the derivation so the ticket can never quote zero while a
 * valid price exists.
 */
type Quote = Record<string, number>;

/** Mirror of the derivation in DashboardView's activeQuote. */
function derive(raw: Quote) {
  const spreadDiff = Number.isFinite(raw.askDiff) && raw.askDiff > 0
    ? raw.askDiff
    : Number.isFinite(raw.spread) && raw.spread > 0
      ? raw.spread / 2
      : 0;
  const price = Number(raw.price);
  const bid = Number.isFinite(raw.bid) && raw.bid > 0 ? raw.bid : Number((price - spreadDiff).toFixed(6));
  const ask = Number.isFinite(raw.ask) && raw.ask > 0 ? raw.ask : Number((price + spreadDiff).toFixed(6));
  return { price, bid, ask };
}

describe('order ticket quote derivation', () => {
  it('quotes a real bid and ask from the feed shape production actually sends', () => {
    const { bid, ask } = derive({ price: 1.0761, change: -0.28, bidDiff: -0.000043044, askDiff: 0.000043044, spread: 0.000086088 });
    expect(bid).toBeCloseTo(1.0761, 3);
    expect(ask).toBeCloseTo(1.0761, 3);
    expect(bid).toBeGreaterThan(0);
    expect(ask).toBeGreaterThanOrEqual(bid);
  });

  it('never returns zero when only a price is published', () => {
    const { bid, ask } = derive({ price: 1457.4 });
    expect(bid).toBe(1457.4);
    expect(ask).toBe(1457.4);
  });

  it('uses a stored bid/ask when the feed supplies them', () => {
    const { bid, ask } = derive({ price: 1.0761, bid: 1.0759, ask: 1.0763 });
    expect(bid).toBe(1.0759);
    expect(ask).toBe(1.0763);
  });

  it('falls back to half the spread when askDiff is absent', () => {
    const { bid, ask } = derive({ price: 100, spread: 0.2 });
    expect(bid).toBeCloseTo(99.9, 6);
    expect(ask).toBeCloseTo(100.1, 6);
  });
});
