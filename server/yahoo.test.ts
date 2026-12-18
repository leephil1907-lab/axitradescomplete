import { describe, expect, it } from 'vitest';
import { yahooPriceInDisplayCurrency } from './yahoo';

describe('Yahoo display-currency normalization', () => {
  it('converts US-cent and pence quotes to their major currency', () => {
    expect(yahooPriceInDisplayCurrency(273.25, 'USX')).toBe(2.7325);
    expect(yahooPriceInDisplayCurrency('17.77', 'usx')).toBe(0.1777);
    expect(yahooPriceInDisplayCurrency(250, 'GBX')).toBe(2.5);
  });

  it('leaves major-currency prices unchanged', () => {
    expect(yahooPriceInDisplayCurrency(91.66, 'USD')).toBe(91.66);
    expect(yahooPriceInDisplayCurrency(0.9296, 'CHF')).toBe(0.9296);
  });

  it('does not turn missing or invalid history fields into zero prices', () => {
    expect(yahooPriceInDisplayCurrency(null, 'USX')).toBeNull();
    expect(yahooPriceInDisplayCurrency(undefined, 'USX')).toBeNull();
    expect(yahooPriceInDisplayCurrency('not-a-price', 'USX')).toBeNull();
  });
});
