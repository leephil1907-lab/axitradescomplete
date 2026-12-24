import { emaSeries } from '../tradingBotControlPlane';

/**
 * Axi AI Trader signal engine (Stage 3) — pure, deterministic evaluators.
 *
 * The engine observes dense live price samples (see the AI Trader sample
 * store in aiTraderControlPlane, fed by the 2s quote loop) rather than
 * broker candles, because no OHLC candle feed exists in this codebase.
 * Strategy definitions therefore map onto sample windows honestly:
 *  - "multi-timeframe" trend alignment = EMA stack over sample windows
 *    (fast/mid/slow), MACD over the same series.
 *  - ATR = mean absolute sample-to-sample move over the ATR period
 *    (a true-range proxy; without OHLC there is no high/low range).
 *  - Breakout support/resistance = prior-window sample extremes, with
 *    tick-activity confirmation from sample density.
 *  - RSI divergence = swing highs/lows (sample-based) vs Wilder RSI.
 * Evaluators never place trades; they emit candidate signals with a
 * confidence score and ATR/structure-based SL/TP suggestions. Reconciliation
 * then rejects conflicting or low-quality candidates before persistence.
 * Minimum sample counts come from the strategy params — with too little
 * history an evaluator returns "no signal" with the exact shortfall named.
 */

export interface SignalSample { ts: number; price: number }
export type SignalSide = 'BUY' | 'SELL';

export interface StrategyConfigLite {
  key: string;
  version: number;
  params: Record<string, any>;
}

export interface RawSignal {
  strategyKey: string;
  strategyVersion: number;
  symbol: string;
  side: SignalSide;
  price: number;
  confidence: number;
  stopLoss: number | null;
  takeProfit: number | null;
  reason: string;
}

export interface StrategyEvaluation {
  signal: RawSignal | null;
  reason: string;
}

export interface ReconciledSignal extends RawSignal {
  status: 'approved' | 'rejected';
}

export const AI_TRADER_STRATEGY_KEYS = ['trend_following', 'breakout', 'reversal'] as const;

function roundPrice(value: number): number {
  return Number(value.toPrecision(8));
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function numParam(params: Record<string, any>, key: string, fallback: number, min = 0): number {
  const n = Number(params?.[key]);
  return Number.isFinite(n) && n >= min ? n : fallback;
}

function intParam(params: Record<string, any>, key: string, fallback: number, min = 1): number {
  const n = Math.floor(numParam(params, key, fallback, min));
  return n >= min ? n : fallback;
}

function fmt(value: number): string {
  return String(Number(value.toFixed(6)));
}

export function sortedSamples(samples: SignalSample[]): SignalSample[] {
  return [...samples]
    .filter((s) => Number.isFinite(s?.price) && s.price > 0 && Number.isFinite(s?.ts))
    .sort((a, b) => a.ts - b.ts);
}

function emaLast(values: number[], period: number): number | null {
  const series = emaSeries(values, period);
  for (let i = series.length - 1; i >= 0; i -= 1) {
    if (series[i] !== null) return series[i];
  }
  return null;
}

/** MACD histogram at the last sample, or null when history is too short. */
export function macdHistogram(values: number[], fast: number, slow: number, signalPeriod: number): number | null {
  if (values.length < slow + signalPeriod) return null;
  const fastEma = emaSeries(values, fast);
  const slowEma = emaSeries(values, slow);
  const macdLine: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    if (fastEma[i] !== null && slowEma[i] !== null) macdLine.push(fastEma[i]! - slowEma[i]!);
  }
  if (macdLine.length < signalPeriod + 1) return null;
  const signalLine = emaSeries(macdLine, signalPeriod);
  const macdLast = macdLine[macdLine.length - 1];
  const signalLast = signalLine[signalLine.length - 1];
  if (signalLast === null || !Number.isFinite(macdLast)) return null;
  return macdLast - signalLast;
}

/** Wilder RSI over a close series (null until `period + 1` values exist). */
export function rsiSeries(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  if (period < 1 || values.length < period + 1) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gain += diff; else loss -= diff;
  }
  gain /= period;
  loss /= period;
  const rsiOf = (g: number, l: number) => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[period] = rsiOf(gain, loss);
  for (let i = period + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    gain = (gain * (period - 1) + (diff > 0 ? diff : 0)) / period;
    loss = (loss * (period - 1) + (diff < 0 ? -diff : 0)) / period;
    out[i] = rsiOf(gain, loss);
  }
  return out;
}

/**
 * ATR proxy: mean absolute move between consecutive samples over the last
 * `period` moves. Without OHLC bars there is no true range; this is the
 * honest sample-based equivalent and is labelled as such in reasons.
 */
export function atrProxy(samples: SignalSample[], period: number): number {
  if (samples.length < 2 || period < 1) return 0;
  const moves: number[] = [];
  for (let i = samples.length - 1; i >= 1 && moves.length < period; i -= 1) {
    moves.push(Math.abs(samples[i].price - samples[i - 1].price));
  }
  if (!moves.length) return 0;
  return moves.reduce((sum, m) => sum + m, 0) / moves.length;
}

interface SwingPoint { index: number; value: number }

/** Swing highs/lows with the same strictness as the bot's bracket detector. */
export function swingPoints(values: number[], wing = 2): { highs: SwingPoint[]; lows: SwingPoint[] } {
  const highs: SwingPoint[] = [];
  const lows: SwingPoint[] = [];
  for (let i = wing; i < values.length - wing; i += 1) {
    const value = values[i];
    let isHigh = value > values[i - 1];
    let isLow = value < values[i - 1];
    for (let j = i - wing; j <= i + wing && (isHigh || isLow); j += 1) {
      if (j === i) continue;
      if (values[j]! > value) isHigh = false;
      if (values[j]! < value) isLow = false;
    }
    if (isHigh) highs.push({ index: i, value });
    if (isLow) lows.push({ index: i, value });
  }
  return { highs, lows };
}

function tickActivity(samples: SignalSample[], nowMs: number, windowMinutes: number): { recent: number; prior: number; ratio: number } {
  const windowMs = Math.max(1, windowMinutes) * 60_000;
  let recent = 0;
  let prior = 0;
  for (const s of samples) {
    if (s.ts >= nowMs - windowMs) recent += 1;
    else if (s.ts >= nowMs - 2 * windowMs) prior += 1;
  }
  return { recent, prior, ratio: prior > 0 ? recent / prior : (recent > 0 ? 1 : 0) };
}

export interface SignalContext {
  symbol: string;
  price: number;
  samples: SignalSample[]; // ascending, positive prices
  nowMs: number;
}

// ---------------------------------------------------------------------------
// Strategy A — Trend Following (EMA stack + MACD + ATR stops)
// ---------------------------------------------------------------------------

export function evaluateTrendFollowing(ctx: SignalContext, config: StrategyConfigLite): StrategyEvaluation {
  const { params } = config;
  const emaFast = intParam(params, 'emaFast', 20, 2);
  const emaMid = intParam(params, 'emaMid', 50, 3);
  const emaSlow = intParam(params, 'emaSlow', 200, 5);
  const macdParams = (params.macd && typeof params.macd === 'object') ? params.macd : {};
  const macdFast = intParam(macdParams, 'fast', 12, 2);
  const macdSlow = intParam(macdParams, 'slow', 26, 3);
  const macdSignal = intParam(macdParams, 'signal', 9, 2);
  const atrPeriod = intParam(params, 'atrPeriod', 14, 2);
  const atrMultiplier = numParam(params, 'atrMultiplier', 2, 0.1);
  const qualityScalePct = numParam(params, 'qualityScalePct', 0.5, 0.01);
  const requireMultiTimeframe = params.requireMultiTimeframe !== false;
  const requireMacd = params.macd !== undefined; // seed params carry a macd block => confirmation required

  const need = Math.max(emaSlow, macdSlow + macdSignal);
  const n = ctx.samples.length;
  if (n < need) {
    return { signal: null, reason: `insufficient history for the EMA${emaSlow} trend stack (need ≥${need} samples, have ${n})` };
  }
  const values = ctx.samples.map((s) => s.price);
  const fast = emaLast(values, emaFast);
  const mid = emaLast(values, emaMid);
  const slow = emaLast(values, emaSlow);
  if (fast === null || mid === null || slow === null) {
    return { signal: null, reason: `insufficient history for the EMA${emaSlow} trend stack (need ≥${need} samples, have ${n})` };
  }

  const buyStack = requireMultiTimeframe ? (fast > mid && mid > slow) : fast > slow;
  const sellStack = requireMultiTimeframe ? (fast < mid && mid < slow) : fast < slow;
  const priceBUY = ctx.price > mid;
  const priceSELL = ctx.price < mid;
  let side: SignalSide | null = null;
  if (buyStack && priceBUY) side = 'BUY';
  else if (sellStack && priceSELL) side = 'SELL';
  if (!side) {
    return { signal: null, reason: `EMA stack not aligned for a trend entry (fast ${fmt(fast)}, mid ${fmt(mid)}, slow ${fmt(slow)}, price ${fmt(ctx.price)})` };
  }

  let hist: number | null = null;
  let macdNeutral = false;
  if (requireMacd) {
    hist = macdHistogram(values, macdFast, macdSlow, macdSignal);
    if (hist === null) return { signal: null, reason: 'insufficient history for MACD confirmation' };
    const opposed = (side === 'BUY' && hist < 0) || (side === 'SELL' && hist > 0);
    // On a perfectly steady trend the histogram converges to ~0; that is
    // neutral momentum, not opposition. Beyond a small epsilon it genuinely
    // disagrees with the stack and blocks the signal.
    const neutralBand = ctx.price * 0.0002;
    if (opposed && Math.abs(hist) > neutralBand) {
      return { signal: null, reason: `MACD does not confirm the ${side} EMA stack (histogram ${fmt(hist)})` };
    }
    macdNeutral = Math.abs(hist) <= neutralBand;
  }

  const atr = atrProxy(ctx.samples, atrPeriod);
  const separationPct = (Math.abs(fast - slow) / ctx.price) * 100;
  const confidence = clamp01((separationPct / qualityScalePct) * (macdNeutral ? 0.7 : 1));
  let stopLoss: number | null = null;
  let takeProfit: number | null = null;
  let atrNote = 'ATR unavailable, no stop suggestion';
  if (atr > 0) {
    const risk = atrMultiplier * atr;
    stopLoss = roundPrice(side === 'BUY' ? ctx.price - risk : ctx.price + risk);
    takeProfit = roundPrice(side === 'BUY' ? ctx.price + risk * 1.5 : ctx.price - risk * 1.5);
    atrNote = `${atrMultiplier}×ATR(${atrPeriod}) stop suggestion`;
  }
  return {
    signal: {
      strategyKey: config.key,
      strategyVersion: config.version,
      symbol: ctx.symbol,
      side,
      price: ctx.price,
      confidence,
      stopLoss,
      takeProfit,
      reason: `Trend stack: EMA${emaFast} ${fmt(fast)} ${side === 'BUY' ? '>' : '<'} EMA${emaMid} ${fmt(mid)} ${side === 'BUY' ? '>' : '<'} EMA${emaSlow} ${fmt(slow)} with price on the ${side === 'BUY' ? 'long' : 'short'} side${hist !== null ? (macdNeutral ? `, MACD histogram ${fmt(hist)} neutral in a steady trend` : `, MACD histogram ${fmt(hist)} confirms`) : ''}; ${atrNote}`,
    },
    reason: 'trend signal',
  };
}

// ---------------------------------------------------------------------------
// Strategy B — Breakout (prior range + confirmation tail + activity)
// ---------------------------------------------------------------------------

export function evaluateBreakout(ctx: SignalContext, config: StrategyConfigLite): StrategyEvaluation {
  const { params } = config;
  const lookback = intParam(params, 'lookbackBars', 20, 5);
  const confirmBars = intParam(params, 'confirmBars', 1, 1);
  const filterPct = numParam(params, 'falseBreakoutFilterPct', 0.1, 0);
  const activityWindowMinutes = numParam(params, 'tickActivityWindowMinutes', 15, 1);

  const n = ctx.samples.length;
  const need = lookback + confirmBars + 1;
  if (n < need) {
    return { signal: null, reason: `insufficient history for breakout range (need ≥${need} samples, have ${n})` };
  }
  const prior = ctx.samples.slice(0, n - confirmBars).slice(-lookback);
  const tail = ctx.samples.slice(n - confirmBars);
  const hi = Math.max(...prior.map((s) => s.price));
  const lo = Math.min(...prior.map((s) => s.price));
  const range = hi - lo;

  const heldAbove = tail.every((s) => s.price > hi);
  const heldBelow = tail.every((s) => s.price < lo);
  const buyPenetrationPct = ((ctx.price - hi) / hi) * 100;
  const sellPenetrationPct = ((lo - ctx.price) / lo) * 100;
  const touchedAbove = tail.some((s) => s.price > hi) || ctx.price > hi;
  const touchedBelow = tail.some((s) => s.price < lo) || ctx.price < lo;

  let side: SignalSide | null = null;
  if (heldAbove && buyPenetrationPct >= filterPct) side = 'BUY';
  else if (heldBelow && sellPenetrationPct >= filterPct) side = 'SELL';

  if (!side) {
    if ((touchedAbove && !heldAbove) || (touchedBelow && !heldBelow) || (touchedAbove && buyPenetrationPct < filterPct) || (touchedBelow && sellPenetrationPct < filterPct)) {
      return { signal: null, reason: `false breakout filtered: price touched the ${range > 0 ? fmt(lo) : ''}–${fmt(hi)} range edge but did not hold beyond it by ≥${filterPct}%` };
    }
    return { signal: null, reason: `no breakout: price ${fmt(ctx.price)} inside the prior ${lookback}-sample range ${fmt(lo)}–${fmt(hi)}` };
  }

  const activity = tickActivity(ctx.samples, ctx.nowMs, activityWindowMinutes);
  const penetrationPct = side === 'BUY' ? buyPenetrationPct : sellPenetrationPct;
  let confidence = 0.55 + Math.min(0.2, penetrationPct * 0.5);
  confidence += activity.ratio >= 1.2 ? 0.15 : activity.ratio >= 1 ? 0.05 : activity.ratio > 0 ? -0.05 : 0;
  confidence = clamp01(confidence);

  const buffer = ctx.price * 0.0002;
  const stopLoss = roundPrice(side === 'BUY' ? lo - buffer : hi + buffer);
  const takeProfit = roundPrice(side === 'BUY' ? ctx.price + range : ctx.price - range);
  return {
    signal: {
      strategyKey: config.key,
      strategyVersion: config.version,
      symbol: ctx.symbol,
      side,
      price: ctx.price,
      confidence,
      stopLoss,
      takeProfit,
      reason: `Breakout: price held ${side === 'BUY' ? 'above' : 'below'} the prior ${lookback}-sample range ${fmt(lo)}–${fmt(hi)}+${filterPct}% through the ${confirmBars}-sample confirmation tail (penetration ${fmt(penetrationPct)}%); tick activity ${activity.recent} recent vs ${activity.prior} prior samples (×${fmt(activity.ratio)})`,
    },
    reason: 'breakout signal',
  };
}

// ---------------------------------------------------------------------------
// Strategy C — Reversal (RSI divergence + momentum + volatility filter)
// ---------------------------------------------------------------------------

function findDivergencePair(points: SwingPoint[], priceValues: number[], rsi: Array<number | null>, kind: 'high' | 'low', minGap: number) {
  for (let j = points.length - 1; j >= 1; j -= 1) {
    const newer = points[j]!;
    if (rsi[newer.index] === null || rsi[newer.index] === undefined) continue;
    for (let i = j - 1; i >= 0; i -= 1) {
      const older = points[i]!;
      if (newer.index - older.index < minGap) continue;
      if (rsi[older.index] === null || rsi[older.index] === undefined) continue;
      const priceDiv = kind === 'high' ? newer.value > older.value : newer.value < older.value;
      const rsiDiv = kind === 'high'
        ? rsi[newer.index]! < rsi[older.index]!
        : rsi[newer.index]! > rsi[older.index]!;
      if (priceDiv && rsiDiv) return { older, newer, priceValues };
      break; // only the most recent valid pair counts
    }
  }
  return null;
}

export function evaluateReversal(ctx: SignalContext, config: StrategyConfigLite): StrategyEvaluation {
  const { params } = config;
  const rsiPeriod = intParam(params, 'rsiPeriod', 14, 2);
  const divergenceLookback = intParam(params, 'divergenceLookback', 14, 3);
  const requireMomentum = params.requireMomentumConfirmation !== false;
  const volFilter = (params.volatilityFilter && typeof params.volatilityFilter === 'object') ? params.volatilityFilter : {};
  const volAtrPeriod = intParam(volFilter, 'atrPeriod', 14, 2);
  const minAtrPct = numParam(volFilter, 'minAtrPct', 0.05, 0);

  const n = ctx.samples.length;
  const need = Math.max(30, rsiPeriod + 18);
  if (n < need) {
    return { signal: null, reason: `insufficient history for RSI divergence (need ≥${need} samples, have ${n})` };
  }

  const atr = atrProxy(ctx.samples, volAtrPeriod);
  const atrPct = (atr / ctx.price) * 100;
  if (minAtrPct > 0 && atrPct < minAtrPct) {
    return { signal: null, reason: `volatility filter: ATR proxy ${fmt(atrPct)}% below minimum ${minAtrPct}% — market too quiet to reverse` };
  }

  const values = ctx.samples.map((s) => s.price);
  const rsi = rsiSeries(values, rsiPeriod);
  const rsiLast = rsi[rsi.length - 1];
  const rsiPrev = rsi[rsi.length - 2];
  if (rsiLast === null || rsiLast === undefined) {
    return { signal: null, reason: 'insufficient history for RSI divergence' };
  }
  const { highs, lows } = swingPoints(values, 2);
  const minGap = Math.max(3, Math.min(divergenceLookback, 14));

  const bearish = findDivergencePair(highs, values, rsi, 'high', minGap);
  if (bearish) {
    const momentumOk = !requireMomentum || (rsiPrev !== null && rsiPrev !== undefined && rsiLast < rsiPrev) || rsiLast < 55;
    if (momentumOk) {
      const rsiDiff = Math.abs(rsi[bearish.newer.index]! - rsi[bearish.older.index]!);
      const priceDiffPct = Math.abs(((bearish.newer.value - bearish.older.value) / bearish.older.value) * 100);
      const confidence = clamp01(0.55 + Math.min(0.35, rsiDiff / 60) + Math.min(0.1, priceDiffPct));
      const stopLoss = roundPrice(bearish.newer.value * 1.001);
      const risk = stopLoss - ctx.price;
      return {
        signal: {
          strategyKey: config.key,
          strategyVersion: config.version,
          symbol: ctx.symbol,
          side: 'SELL',
          price: ctx.price,
          confidence,
          stopLoss,
          takeProfit: risk > 0 ? roundPrice(ctx.price - risk * 1.5) : null,
          reason: `Bearish RSI divergence: price made a higher swing high (${fmt(bearish.older.value)} → ${fmt(bearish.newer.value)}) while RSI fell (${fmt(rsi[bearish.older.index]!)} → ${fmt(rsi[bearish.newer.index]!)}); momentum confirms (RSI ${fmt(rsiLast)})`,
        },
        reason: 'reversal signal',
      };
    }
  }

  const bullish = findDivergencePair(lows, values, rsi, 'low', minGap);
  if (bullish) {
    const momentumOk = !requireMomentum || (rsiPrev !== null && rsiPrev !== undefined && rsiLast > rsiPrev) || rsiLast > 45;
    if (momentumOk) {
      const rsiDiff = Math.abs(rsi[bullish.newer.index]! - rsi[bullish.older.index]!);
      const priceDiffPct = Math.abs(((bullish.newer.value - bullish.older.value) / bullish.older.value) * 100);
      const confidence = clamp01(0.55 + Math.min(0.35, rsiDiff / 60) + Math.min(0.1, priceDiffPct));
      const stopLoss = roundPrice(bullish.newer.value * 0.999);
      const risk = ctx.price - stopLoss;
      return {
        signal: {
          strategyKey: config.key,
          strategyVersion: config.version,
          symbol: ctx.symbol,
          side: 'BUY',
          price: ctx.price,
          confidence,
          stopLoss,
          takeProfit: risk > 0 ? roundPrice(ctx.price + risk * 1.5) : null,
          reason: `Bullish RSI divergence: price made a lower swing low (${fmt(bullish.older.value)} → ${fmt(bullish.newer.value)}) while RSI rose (${fmt(rsi[bullish.older.index]!)} → ${fmt(rsi[bullish.newer.index]!)}); momentum confirms (RSI ${fmt(rsiLast)})`,
        },
        reason: 'reversal signal',
      };
    }
  }

  return { signal: null, reason: 'no RSI divergence with momentum confirmation at the latest swings' };
}

// ---------------------------------------------------------------------------
// Generation + reconciliation
// ---------------------------------------------------------------------------

export function evaluateStrategy(ctx: SignalContext, config: StrategyConfigLite): StrategyEvaluation {
  switch (config.key) {
    case 'trend_following': return evaluateTrendFollowing(ctx, config);
    case 'breakout': return evaluateBreakout(ctx, config);
    case 'reversal': return evaluateReversal(ctx, config);
    default: return { signal: null, reason: `unknown strategy "${config.key}"` };
  }
}

/** Evaluate every enabled strategy for one symbol; returns only fired signals. */
export function generateStrategySignals(input: {
  symbol: string;
  price: number;
  samples: SignalSample[];
  nowMs: number;
  strategies: StrategyConfigLite[];
}): RawSignal[] {
  const samples = sortedSamples(input.samples);
  if (!Number.isFinite(input.price) || input.price <= 0 || samples.length < 2) return [];
  const ctx: SignalContext = { symbol: input.symbol, price: input.price, samples, nowMs: input.nowMs };
  const fired: RawSignal[] = [];
  for (const config of input.strategies) {
    const evaluation = evaluateStrategy(ctx, config);
    if (evaluation.signal) fired.push(evaluation.signal);
  }
  return fired;
}

/**
 * Cross-strategy reconciliation: opposing signals on the same symbol reject
 * each other, and anything below the confidence floor is rejected as
 * low-quality. Survivors are approved for the Stage 4/5 pipeline.
 */
export function reconcileSignals(signals: RawSignal[], opts: { minConfidence: number }): ReconciledSignal[] {
  const minConfidence = clamp01(opts.minConfidence);
  const bySymbol = new Map<string, RawSignal[]>();
  for (const signal of signals) {
    const list = bySymbol.get(signal.symbol) || [];
    list.push(signal);
    bySymbol.set(signal.symbol, list);
  }
  const out: ReconciledSignal[] = [];
  for (const signal of signals) {
    const siblings = bySymbol.get(signal.symbol) || [];
    const hasOpposite = siblings.some((s) => s.side !== signal.side);
    if (hasOpposite) {
      out.push({ ...signal, status: 'rejected', reason: `${signal.reason} | rejected: conflicting signals across strategies on ${signal.symbol}` });
    } else if (signal.confidence < minConfidence) {
      out.push({ ...signal, status: 'rejected', reason: `${signal.reason} | rejected: low quality (confidence ${signal.confidence.toFixed(2)} below minimum ${minConfidence.toFixed(2)})` });
    } else {
      out.push({ ...signal, status: 'approved', reason: signal.reason });
    }
  }
  return out;
}
