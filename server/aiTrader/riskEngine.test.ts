import { describe, expect, it } from 'vitest';
import {
  dailyLossPct,
  drawdownPctFromPeak,
  evaluateRiskGate,
  type RiskEngineInput,
} from './riskEngine';

const PROFILE = { riskPerTradePct: 0.5, maxDailyLossPct: 2, maxDrawdownPct: 5, maxOpenPositions: 3 };

function baseInput(over: Partial<RiskEngineInput> = {}): RiskEngineInput {
  return {
    profile: { ...PROFILE },
    balance: 10_000,
    openPositions: 0,
    dailyRealizedPnl: 0,
    dayStartBalance: 10_000,
    currentDrawdownPct: 0,
    candidate: { symbol: 'EURUSD', side: 'BUY', price: 1.1, stopLoss: 1.095, takeProfit: 1.11 },
    ...over,
  };
}
const FX = { pipSize: 0.0001 };

describe('risk sizing', () => {
  it('sizes volume from risk budget ÷ (stop pips × pip value), rounded down', () => {
    // Risk: 0.5% of 10,000 = $50. Stop: 50 pips × $10 = $500/lot → 0.10 lots.
    const result = evaluateRiskGate(baseInput(), FX);
    expect(result.allowed).toBe(true);
    expect(result.volume).toBeCloseTo(0.1, 6);
    expect(result.riskAmountUsd).toBe(50);
    expect(result.stopDistancePips).toBeCloseTo(50, 6);
  });

  it('rounds down to the step so risk never exceeds budget', () => {
    const result = evaluateRiskGate(baseInput({
      candidate: { symbol: 'EURUSD', side: 'BUY', price: 1.1, stopLoss: 1.096, takeProfit: 1.11 }, // 40 pips
    }), FX);
    // 50 / (40×10) = 0.125 → 0.12 lots.
    expect(result.volume).toBe(0.12);
  });

  it('caps volume at the maximum and notes it', () => {
    const result = evaluateRiskGate(baseInput({ balance: 1_000_000 }), FX);
    expect(result.allowed).toBe(true);
    expect(result.volume).toBe(5);
    expect(result.notes[0]).toContain('capped');
  });

  it('blocks when the risk-sized volume is below the broker minimum', () => {
    const result = evaluateRiskGate(baseInput({
      balance: 100, // risk budget $0.50 vs $500/lot stop risk → 0.001 lots
    }), FX);
    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toContain('risk_sizing_below_minimum');
    expect(result.volume).toBeNull();
  });
});

describe('risk blocks', () => {
  it('requires both SL and TP on the correct side', () => {
    const noSl = evaluateRiskGate(baseInput({
      candidate: { symbol: 'EURUSD', side: 'BUY', price: 1.1, stopLoss: null, takeProfit: 1.11 },
    }), FX);
    expect(noSl.blockedBy).toContain('missing_stop_loss');

    const wrongSide = evaluateRiskGate(baseInput({
      candidate: { symbol: 'EURUSD', side: 'BUY', price: 1.1, stopLoss: 1.105, takeProfit: 1.11 },
    }), FX);
    expect(wrongSide.blockedBy).toContain('invalid_stop_loss_side');

    const noTp = evaluateRiskGate(baseInput({
      candidate: { symbol: 'EURUSD', side: 'SELL', price: 1.1, stopLoss: 1.105, takeProfit: null },
    }), FX);
    expect(noTp.blockedBy).toContain('missing_take_profit');
  });

  it('blocks at the open-position limit', () => {
    const result = evaluateRiskGate(baseInput({ openPositions: 3 }), FX);
    expect(result.blockedBy).toContain('max_open_positions_reached');
  });

  it('blocks once the daily-loss budget is consumed', () => {
    expect(evaluateRiskGate(baseInput({ dailyRealizedPnl: -199 }), FX).blockedBy).not.toContain('max_daily_loss_reached');
    expect(evaluateRiskGate(baseInput({ dailyRealizedPnl: -200 }), FX).blockedBy).toContain('max_daily_loss_reached');
    expect(evaluateRiskGate(baseInput({ dailyRealizedPnl: 500 }), FX).blockedBy).not.toContain('max_daily_loss_reached');
  });

  it('blocks at the drawdown limit', () => {
    const result = evaluateRiskGate(baseInput({ currentDrawdownPct: 5 }), FX);
    expect(result.blockedBy).toContain('max_drawdown_reached');
  });

  it('blocks on a non-positive balance and accumulates independent reasons', () => {
    const result = evaluateRiskGate(baseInput({ balance: 0, openPositions: 9 }), FX);
    expect(result.allowed).toBe(false);
    expect(result.blockedBy).toContain('invalid_balance');
    expect(result.blockedBy).toContain('max_open_positions_reached');
  });
});

describe('helpers', () => {
  it('computes daily-loss and drawdown percentages', () => {
    expect(dailyLossPct(-250, 10_000)).toBe(2.5);
    expect(dailyLossPct(100, 10_000)).toBe(0);
    expect(dailyLossPct(-250, 0)).toBe(0);
    expect(drawdownPctFromPeak(9500, 10_000)).toBe(5);
    expect(drawdownPctFromPeak(10_500, 10_000)).toBe(0);
    expect(drawdownPctFromPeak(9000, 0)).toBe(0);
  });
});
