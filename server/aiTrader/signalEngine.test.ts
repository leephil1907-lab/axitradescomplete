import { describe, expect, it } from 'vitest';
import {
  atrProxy,
  evaluateBreakout,
  evaluateReversal,
  evaluateTrendFollowing,
  generateStrategySignals,
  reconcileSignals,
  rsiSeries,
  type RawSignal,
  type SignalSample,
} from './signalEngine';

function samplesFrom(values: number[], stepMs = 1000, endTs?: number): SignalSample[] {
  const end = endTs ?? 1_800_000_000_000;
  return values.map((price, i) => ({ ts: end - (values.length - i) * stepMs, price }));
}

function ramp(start: number, step: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => start + step * i);
}

const TREND_PARAMS = {
  emaFast: 3, emaMid: 5, emaSlow: 9,
  macd: { fast: 3, slow: 6, signal: 3 },
  atrPeriod: 5, atrMultiplier: 2, requireMultiTimeframe: true, qualityScalePct: 0.5,
};

describe('helpers', () => {
  it('RSI saturates at 100 on a monotonic rise and 0 on a monotonic fall', () => {
    const up = rsiSeries(ramp(100, 1, 30), 14);
    expect(up[up.length - 1]).toBe(100);
    const down = rsiSeries(ramp(130, -1, 30), 14);
    expect(down[down.length - 1]).toBe(0);
  });

  it('ATR proxy is the mean absolute recent move', () => {
    const s = samplesFrom([100, 101, 99, 102, 100, 101]);
    expect(atrProxy(s, 2)).toBeCloseTo(1.5, 6); // |100-102|=2, |101-100|=1 → 1.5
  });
});

describe('trend following', () => {
  const cfg = { key: 'trend_following', version: 2, params: TREND_PARAMS };

  it('fires BUY on an aligned rising stack with ATR-based stops', () => {
    const values = ramp(100, 0.25, 80);
    const samples = samplesFrom(values);
    const result = evaluateTrendFollowing({ symbol: 'EURUSD', price: values[values.length - 1]!, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toMatchObject({ side: 'BUY', strategyKey: 'trend_following', strategyVersion: 2 });
    expect(result.signal!.stopLoss!).toBeLessThan(result.signal!.price);
    expect(result.signal!.takeProfit!).toBeGreaterThan(result.signal!.price);
    expect(result.signal!.confidence).toBeGreaterThan(0);
    expect(result.signal!.reason).toContain('EMA3');
  });

  it('fires SELL on an aligned falling stack', () => {
    const values = ramp(120, -0.25, 80);
    const samples = samplesFrom(values);
    const result = evaluateTrendFollowing({ symbol: 'EURUSD', price: values[values.length - 1]!, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal?.side).toBe('SELL');
    expect(result.signal!.stopLoss!).toBeGreaterThan(result.signal!.price);
  });

  it('returns no signal on a flat series and names the missing alignment', () => {
    const values = Array.from({ length: 80 }, () => 100);
    const samples = samplesFrom(values);
    const result = evaluateTrendFollowing({ symbol: 'EURUSD', price: 100, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toBeNull();
    expect(result.reason).toContain('not aligned');
  });

  it('names the exact history shortfall when the slow EMA is unavailable', () => {
    const samples = samplesFrom(ramp(100, 0.25, 20));
    const result = evaluateTrendFollowing(
      { symbol: 'EURUSD', price: 105, samples, nowMs: samples[samples.length - 1]!.ts },
      { key: 'trend_following', version: 1, params: {} },
    );
    expect(result.signal).toBeNull();
    expect(result.reason).toContain('insufficient history');
    expect(result.reason).toContain('EMA200');
  });
});

describe('breakout', () => {
  const cfg = { key: 'breakout', version: 1, params: { lookbackBars: 10, confirmBars: 2, falseBreakoutFilterPct: 0.1, tickActivityWindowMinutes: 15 } };
  // 30 samples oscillating in 100–102, then a two-sample close above 102.
  const rangeValues = Array.from({ length: 30 }, (_, i) => 101 + Math.sin(i / 2.5) * 1.0);

  it('fires BUY when price holds above the range through the confirmation tail', () => {
    const values = [...rangeValues, 102.25, 102.45];
    const samples = samplesFrom(values);
    const result = evaluateBreakout({ symbol: 'XAUUSD', price: 102.45, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toMatchObject({ side: 'BUY', symbol: 'XAUUSD' });
    expect(result.signal!.stopLoss!).toBeLessThan(102);
    expect(result.signal!.takeProfit!).toBeGreaterThan(102.45);
    expect(result.signal!.reason).toContain('Breakout');
  });

  it('filters a false breakout that closes back inside the range', () => {
    const values = [...rangeValues, 102.6, 101.4];
    const samples = samplesFrom(values);
    const result = evaluateBreakout({ symbol: 'XAUUSD', price: 101.4, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toBeNull();
    expect(result.reason).toContain('false breakout filtered');
  });

  it('reports no breakout inside the range', () => {
    const samples = samplesFrom(rangeValues);
    const result = evaluateBreakout({ symbol: 'XAUUSD', price: 101, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toBeNull();
    expect(result.reason).toContain('no breakout');
  });
});

describe('reversal (RSI divergence)', () => {
  const cfg = {
    key: 'reversal', version: 1,
    params: { rsiPeriod: 14, divergenceLookback: 14, requireMomentumConfirmation: true, volatilityFilter: { atrPeriod: 14, minAtrPct: 0.05 } },
  };

  function bearishSeries(): number[] {
    const up = ramp(100, 0.6, 20); // → 111.4 peak area
    const down = ramp(111.4, -0.7, 6).slice(1); // pullback
    const weakRise = ramp(down[down.length - 1]!, 0.35, 14).slice(1); // higher high, weaker momentum
    const fade = ramp(weakRise[weakRise.length - 1]!, -0.2, 3).slice(1);
    return [...up, ...down, ...weakRise, ...fade];
  }

  it('fires SELL on bearish divergence with momentum confirmation', () => {
    const values = bearishSeries();
    const samples = samplesFrom(values);
    const result = evaluateReversal({ symbol: 'GBPUSD', price: values[values.length - 1]!, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toMatchObject({ side: 'SELL', symbol: 'GBPUSD' });
    expect(result.signal!.stopLoss!).toBeGreaterThan(result.signal!.price);
    expect(result.signal!.reason).toContain('Bearish RSI divergence');
  });

  it('fires BUY on the mirrored bullish divergence', () => {
    const values = bearishSeries().map((v) => 230 - v);
    const samples = samplesFrom(values);
    const result = evaluateReversal({ symbol: 'GBPUSD', price: values[values.length - 1]!, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal?.side).toBe('BUY');
    expect(result.signal!.reason).toContain('Bullish RSI divergence');
  });

  it('applies the volatility filter on a dead market', () => {
    const values = Array.from({ length: 80 }, (_, i) => 100 + (i % 2 === 0 ? 0.01 : -0.01));
    const samples = samplesFrom(values);
    const result = evaluateReversal({ symbol: 'EURUSD', price: 100, samples, nowMs: samples[samples.length - 1]!.ts }, cfg);
    expect(result.signal).toBeNull();
    expect(result.reason).toContain('volatility filter');
  });
});

describe('generation + reconciliation', () => {
  const mk = (over: Partial<RawSignal>): RawSignal => ({
    strategyKey: 'trend_following', strategyVersion: 1, symbol: 'EURUSD', side: 'BUY',
    price: 100, confidence: 0.9, stopLoss: 99, takeProfit: 103, reason: 'test signal', ...over,
  });

  it('rejects every signal on a symbol when strategies conflict', () => {
    const out = reconcileSignals([
      mk({ strategyKey: 'trend_following', side: 'BUY' }),
      mk({ strategyKey: 'reversal', side: 'SELL', confidence: 0.8 }),
    ], { minConfidence: 0.55 });
    expect(out.every((s) => s.status === 'rejected')).toBe(true);
    expect(out[0]!.reason).toContain('conflicting signals');
  });

  it('approves agreeing signals and rejects sub-threshold quality', () => {
    const out = reconcileSignals([
      mk({ strategyKey: 'trend_following', confidence: 0.9 }),
      mk({ strategyKey: 'breakout', confidence: 0.7 }),
      mk({ strategyKey: 'reversal', confidence: 0.4, symbol: 'GBPUSD' }),
    ], { minConfidence: 0.55 });
    expect(out.map((s) => s.status)).toEqual(['approved', 'approved', 'rejected']);
    expect(out[2]!.reason).toContain('low quality');
  });

  it('generateStrategySignals only returns fired strategies', () => {
    const values = ramp(100, 0.25, 80);
    const samples = samplesFrom(values);
    const fired = generateStrategySignals({
      symbol: 'EURUSD',
      price: values[values.length - 1]!,
      samples,
      nowMs: samples[samples.length - 1]!.ts,
      strategies: [
        { key: 'trend_following', version: 1, params: TREND_PARAMS },
        { key: 'breakout', version: 1, params: { lookbackBars: 10, confirmBars: 2, falseBreakoutFilterPct: 0.1 } },
        { key: 'mystery', version: 1, params: {} },
      ],
    });
    expect(fired).toContainEqual(expect.objectContaining({ strategyKey: 'trend_following' }));
    expect(fired.map((s) => s.strategyKey)).not.toContain('mystery');
  });
});
