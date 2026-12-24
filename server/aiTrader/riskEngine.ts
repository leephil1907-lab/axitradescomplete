import type { AiTraderRiskProfile } from '../aiTraderControlPlane';

/**
 * Axi AI Trader risk engine (Stage 4) — pure, deterministic gate + sizing.
 *
 * Every strategy-driven order must pass this engine after the Stage 1/2
 * execution gate. It enforces the administrator risk profile (already clamped
 * to the hard safety caps in the control plane):
 *  - stop-loss AND take-profit are mandatory, on the correct side of entry;
 *  - position count, daily-loss and drawdown limits are hard blocks — while
 *    a limit is breached, trading stays blocked (no automatic recovery or
 *    override; the daily figure only resets with the calendar day, and a
 *    drawdown breach stays blocked until an administrator reviews);
 *  - volume is sized from balance × risk-per-trade ÷ stop distance, rounded
 *    DOWN to the broker step so sizing never exceeds the risk budget.
 *
 * Sizing assumption (documented, conservative): pip value of $10 per standard
 * lot per pip (`pipValuePerLotUsd`, operator-overridable). Instruments whose
 * real pip value is lower (e.g. gold) are therefore under-sized, never
 * over-sized. Verify against the broker contract spec before live trading.
 */

export interface RiskCandidate {
  symbol: string;
  side: 'BUY' | 'SELL';
  price: number;
  stopLoss: number | null;
  takeProfit: number | null;
}

export interface RiskEngineInput {
  profile: AiTraderRiskProfile;
  /** Account balance (USD) used for sizing. */
  balance: number;
  /** Currently open positions on the account (provider-verified at sync). */
  openPositions: number;
  /** Realized P&L today in USD (negative = loss). */
  dailyRealizedPnl: number;
  /** Balance at the start of today in USD (for the daily-loss percentage). */
  dayStartBalance: number;
  /** Current drawdown from peak equity, % (0 = at peak). */
  currentDrawdownPct: number;
  candidate: RiskCandidate;
}

export interface RiskEngineOptions {
  pipSize: number;
  pipValuePerLotUsd?: number;
  volumeStep?: number;
  minVolume?: number;
  maxVolume?: number;
}

export interface RiskEvaluation {
  allowed: boolean;
  blockedBy: string[];
  volume: number | null;
  riskAmountUsd: number;
  stopDistancePips: number;
  notes: string[];
}

const DEFAULT_PIP_VALUE_USD = 10;

function roundDownToStep(value: number, step: number): number {
  if (step <= 0) return value;
  // 1e-9 nudge: guards against float dust (e.g. 0.09999999999999995 for an
  // exact 0.10) rounding a true step boundary down a whole step.
  return Math.floor(value / step + 1e-9) * step;
}

export function evaluateRiskGate(input: RiskEngineInput, options: RiskEngineOptions): RiskEvaluation {
  const blockedBy: string[] = [];
  const notes: string[] = [];
  const { profile, candidate } = input;
  const pipValue = options.pipValuePerLotUsd && options.pipValuePerLotUsd > 0 ? options.pipValuePerLotUsd : DEFAULT_PIP_VALUE_USD;
  const step = options.volumeStep && options.volumeStep > 0 ? options.volumeStep : 0.01;
  const minVolume = options.minVolume && options.minVolume > 0 ? options.minVolume : 0.01;
  const maxVolume = options.maxVolume && options.maxVolume > 0 ? options.maxVolume : 5;
  const pipSize = options.pipSize > 0 ? options.pipSize : 0.0001;

  const riskAmountUsd = Math.max(0, (input.balance || 0) * (profile.riskPerTradePct / 100));
  const stopLoss = candidate.stopLoss;
  const takeProfit = candidate.takeProfit;
  const stopDistance = stopLoss !== null && stopLoss !== undefined && Number.isFinite(stopLoss)
    ? Math.abs(candidate.price - stopLoss)
    : 0;
  const stopDistancePips = pipSize > 0 ? stopDistance / pipSize : 0;

  // Mandatory stops, correct side.
  if (stopLoss === null || stopLoss === undefined || !Number.isFinite(stopLoss)) {
    blockedBy.push('missing_stop_loss');
  } else if ((candidate.side === 'BUY' && stopLoss >= candidate.price) || (candidate.side === 'SELL' && stopLoss <= candidate.price)) {
    blockedBy.push('invalid_stop_loss_side');
  }
  if (takeProfit === null || takeProfit === undefined || !Number.isFinite(takeProfit)) {
    blockedBy.push('missing_take_profit');
  } else if ((candidate.side === 'BUY' && takeProfit <= candidate.price) || (candidate.side === 'SELL' && takeProfit >= candidate.price)) {
    blockedBy.push('invalid_take_profit_side');
  }

  if (!Number.isFinite(input.balance) || input.balance <= 0) blockedBy.push('invalid_balance');

  if (input.openPositions >= profile.maxOpenPositions) {
    blockedBy.push('max_open_positions_reached');
  }

  // Daily-loss limit: percentage of day-start balance already lost today.
  if (input.dayStartBalance > 0 && input.dailyRealizedPnl < 0) {
    const dailyLossPct = (Math.abs(input.dailyRealizedPnl) / input.dayStartBalance) * 100;
    if (dailyLossPct >= profile.maxDailyLossPct) blockedBy.push('max_daily_loss_reached');
  } else if (input.dayStartBalance <= 0 && input.dailyRealizedPnl < 0) {
    blockedBy.push('max_daily_loss_reached');
  }

  if (input.currentDrawdownPct >= profile.maxDrawdownPct && profile.maxDrawdownPct > 0) {
    blockedBy.push('max_drawdown_reached');
  }

  let volume: number | null = null;
  if (stopDistancePips > 0 && riskAmountUsd > 0) {
    const rawVolume = riskAmountUsd / (stopDistancePips * pipValue);
    const stepped = roundDownToStep(rawVolume, step);
    if (stepped < minVolume) {
      blockedBy.push('risk_sizing_below_minimum');
      notes.push(`Risk-sized volume ${rawVolume.toFixed(4)} lots is below the ${minVolume} lot minimum for the configured stop distance; trade skipped rather than over-risked.`);
    } else if (stepped > maxVolume) {
      volume = Number(maxVolume.toFixed(8));
      notes.push(`Risk-sized volume ${stepped.toFixed(2)} lots capped at the ${maxVolume} lot maximum (actual risk below budget, never above).`);
    } else {
      volume = Number(stepped.toFixed(8));
    }
  } else if (!blockedBy.includes('missing_stop_loss') && !blockedBy.includes('invalid_stop_loss_side') && !blockedBy.includes('invalid_balance')) {
    blockedBy.push('risk_sizing_below_minimum');
  }

  return {
    allowed: blockedBy.length === 0 && volume !== null,
    blockedBy,
    volume,
    riskAmountUsd,
    stopDistancePips,
    notes,
  };
}

/** Daily realized-loss percentage used by the daily-loss limit (0 when not losing). */
export function dailyLossPct(dailyRealizedPnl: number, dayStartBalance: number): number {
  if (dayStartBalance <= 0 || dailyRealizedPnl >= 0) return 0;
  return (Math.abs(dailyRealizedPnl) / dayStartBalance) * 100;
}

/** Drawdown percentage from peak equity (0 when equity is at/above peak). */
export function drawdownPctFromPeak(equity: number, peakEquity: number): number {
  if (!Number.isFinite(equity) || !Number.isFinite(peakEquity) || peakEquity <= 0 || equity >= peakEquity) return 0;
  return ((peakEquity - equity) / peakEquity) * 100;
}
