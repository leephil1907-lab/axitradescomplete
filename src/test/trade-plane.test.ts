import { describe, expect, it } from 'vitest';
import { contractSizeFor, positionPnl } from '../../server/tradeControlPlane';

/**
 * These two functions decide what a position is worth when real balances move,
 * so they are pinned here rather than trusted to the UI arithmetic.
 */
describe('trade contract sizing', () => {
  it('uses the instrument contract size the terminal displays', () => {
    expect(contractSizeFor('EURUSD')).toBe(100000);
    expect(contractSizeFor('GBPJPY')).toBe(100000);
    expect(contractSizeFor('XAUUSD')).toBe(100);
    expect(contractSizeFor('BTCUSD')).toBe(1);
    expect(contractSizeFor('ETHUSD')).toBe(1);
    expect(contractSizeFor('US30')).toBe(1);
    expect(contractSizeFor('SPX500')).toBe(1);
  });

  it('is case and whitespace insensitive', () => {
    expect(contractSizeFor(' xauusd ')).toBe(100);
  });
});

describe('trade profit and loss', () => {
  it('pays a long when price rises and costs it when price falls', () => {
    // 1 lot EURUSD, 10 pips in the money.
    expect(positionPnl('BUY', 1.1000, 1.1010, 1, 100000)).toBeCloseTo(100, 5);
    expect(positionPnl('BUY', 1.1000, 1.0990, 1, 100000)).toBeCloseTo(-100, 5);
  });

  it('inverts a short', () => {
    expect(positionPnl('SELL', 1.1000, 1.0990, 1, 100000)).toBeCloseTo(100, 5);
    expect(positionPnl('SELL', 1.1000, 1.1010, 1, 100000)).toBeCloseTo(-100, 5);
  });

  it('scales with volume and gold contract size', () => {
    // 0.5 lots of gold moving $2.
    expect(positionPnl('BUY', 2000, 2002, 0.5, 100)).toBeCloseTo(100, 5);
  });

  it('returns exactly zero at the entry price', () => {
    expect(positionPnl('BUY', 1.2345, 1.2345, 2, 100000)).toBe(0);
  });
});
