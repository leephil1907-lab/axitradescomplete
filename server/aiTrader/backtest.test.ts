import { describe, expect, it } from 'vitest';
import { runBacktest } from './backtest';
import type { SignalSample } from './signalEngine';

const TREND = {
  key: 'trend_following', version: 1,
  params: {
    emaFast: 3, emaMid: 5, emaSlow: 9,
    macd: { fast: 3, slow: 6, signal: 3 },
    atrPeriod: 5, atrMultiplier: 2, requireMultiTimeframe: true, qualityScalePct: 0.5,
  },
};

function samplesFrom(values: number[], stepMs = 1000): SignalSample[] {
  const start = 1_800_000_000_000;
  return values.map((price, i) => ({ ts: start + i * stepMs, price }));
}

describe('backtest harness', () => {
  it('takes a trend trade on a sustained ramp and exits at take-profit', () => {
    // Ramp up (trend BUY fires), keep rising long enough to reach 1.5R target.
    const values = Array.from({ length: 120 }, (_, i) => 100 + 0.3 * i);
    const result = runBacktest({ symbol: 'EURUSD', samples: samplesFrom(values), strategies: [TREND], minConfidence: 0.5 });
    expect(result.samplesUsed).toBe(120);
    expect(result.metrics.trades).toBeGreaterThanOrEqual(1);
    const first = result.trades[0]!;
    expect(first.side).toBe('BUY');
    expect(first.exitReason).toBe('take_profit');
    expect(first.resultR).toBeCloseTo(1.5, 3);
    expect(result.metrics.netR).toBeGreaterThan(0);
    expect(result.metrics.winRatePct).not.toBeNull();
    expect(result.assumptions.join(' ')).toContain('not evidence of future profitability');
  });

  it('exits at the stop-loss when price dips through it after entry', () => {
    // Rise, one sharp dip through any nearby stop, then resume rising.
    const up = Array.from({ length: 14 }, (_, i) => 100 + 0.5 * i); // → 106.5
    const dip = [up[up.length - 1]! - 3];
    const resume = Array.from({ length: 30 }, (_, i) => up[up.length - 1]! + 0.5 * (i + 1));
    const result = runBacktest({ symbol: 'EURUSD', samples: samplesFrom([...up, ...dip, ...resume]), strategies: [TREND], minConfidence: 0.5 });
    expect(result.metrics.trades).toBeGreaterThanOrEqual(2);
    const stopped = result.trades.filter((t) => t.exitReason === 'stop_loss');
    expect(stopped.length).toBeGreaterThanOrEqual(1);
    expect(stopped[0]!.resultR).toBeCloseTo(-1, 3);
    expect(result.metrics.maxDrawdownPct).toBeGreaterThan(0);
    expect(result.metrics.losses).toBeGreaterThanOrEqual(1);
  });

  it('deducts the per-trade cost in R', () => {
    const values = Array.from({ length: 120 }, (_, i) => 100 + 0.3 * i);
    const free = runBacktest({ symbol: 'EURUSD', samples: samplesFrom(values), strategies: [TREND], minConfidence: 0.5 });
    const costly = runBacktest({ symbol: 'EURUSD', samples: samplesFrom(values), strategies: [TREND], minConfidence: 0.5, costPerTradeR: 0.1 });
    expect(costly.metrics.trades).toBe(free.metrics.trades);
    expect(costly.metrics.netR).toBeCloseTo(free.metrics.netR - 0.1 * free.metrics.trades, 3);
  });

  it('compounds equity by risk-per-trade and reports consistency', () => {
    const values = Array.from({ length: 120 }, (_, i) => 100 + 0.3 * i);
    const result = runBacktest({
      symbol: 'EURUSD', samples: samplesFrom(values), strategies: [TREND],
      minConfidence: 0.5, initialBalance: 10_000, riskPerTradePct: 1,
    });
    const { metrics } = result;
    expect(metrics.finalBalance).toBeGreaterThan(metrics.initialBalance);
    expect(metrics.returnPct).toBeCloseTo(((metrics.finalBalance - metrics.initialBalance) / metrics.initialBalance) * 100, 2);
    expect(metrics.wins + metrics.losses).toBe(metrics.trades);
    expect(metrics.netR).toBeCloseTo(metrics.grossProfitR - metrics.grossLossR, 3);
  });

  it('returns an empty, honest result for a flat series', () => {
    const values = Array.from({ length: 80 }, () => 100);
    const result = runBacktest({ symbol: 'EURUSD', samples: samplesFrom(values), strategies: [TREND], minConfidence: 0.5 });
    expect(result.metrics.trades).toBe(0);
    expect(result.metrics.winRatePct).toBeNull();
    expect(result.metrics.profitFactor).toBeNull();
    expect(result.metrics.finalBalance).toBe(10_000);
    expect(result.fromTs).not.toBeNull();
  });
});
