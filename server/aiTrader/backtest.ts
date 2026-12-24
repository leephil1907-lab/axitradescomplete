import {
  generateStrategySignals,
  reconcileSignals,
  sortedSamples,
  type SignalSample,
  type StrategyConfigLite,
} from './signalEngine';

/**
 * Axi AI Trader backtest harness (Stage 10 code-side).
 *
 * Replays historical price SAMPLES (the same dense feed the live engine
 * consumes — there is no broker candle history in this codebase) through the
 * real Stage 3 evaluators and reconciliation, then simulates entries at the
 * signal price with the signal's SL/TP. Exits are evaluated sample-by-sample;
 * if a single sample could touch both levels the stop-loss is assumed first
 * (conservative). One simulated position at a time per run.
 *
 * Honest limits, stated in every result:
 *  - sample-based, not tick-based: intra-sample path is unknown;
 *  - no spread/slippage/commission model beyond the optional flat
 *    `costPerTradeR` deduction (in R multiples);
 *  - the stored live sample window is only ~45 minutes — meaningful runs
 *    need operator-supplied sample history via the admin endpoint.
 * A backtest is a sanity check on the evaluators, NOT evidence of future
 * profitability. No performance claim may be derived from it.
 */

export interface BacktestTrade {
  strategyKey: string;
  strategyVersion: number;
  side: 'BUY' | 'SELL';
  entryTs: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  exitTs: number;
  exitPrice: number;
  exitReason: 'take_profit' | 'stop_loss' | 'end_of_data';
  /** Net result in R (risk multiples), after costPerTradeR. */
  resultR: number;
  confidence: number;
}

export interface BacktestResult {
  symbol: string;
  samplesUsed: number;
  fromTs: number | null;
  toTs: number | null;
  strategies: Array<{ key: string; version: number }>;
  minConfidence: number;
  costPerTradeR: number;
  trades: BacktestTrade[];
  skippedInvalidStops: number;
  metrics: {
    trades: number;
    wins: number;
    losses: number;
    winRatePct: number | null;
    netR: number;
    grossProfitR: number;
    grossLossR: number;
    profitFactor: number | null;
    expectancyR: number | null;
    maxDrawdownPct: number;
    initialBalance: number;
    finalBalance: number;
    returnPct: number;
  };
  assumptions: string[];
}

export interface BacktestOptions {
  symbol: string;
  samples: SignalSample[];
  strategies: StrategyConfigLite[];
  minConfidence?: number;
  initialBalance?: number;
  riskPerTradePct?: number;
  /** Flat per-trade cost in R multiples (spread/fees proxy). Default 0. */
  costPerTradeR?: number;
}

export function runBacktest(input: BacktestOptions): BacktestResult {
  const samples = sortedSamples(input.samples);
  const minConfidence = Math.min(1, Math.max(0, input.minConfidence ?? 0.55));
  const initialBalance = input.initialBalance && input.initialBalance > 0 ? input.initialBalance : 10_000;
  const riskPerTradePct = Math.min(100, Math.max(0.01, input.riskPerTradePct ?? 0.5));
  const costPerTradeR = Math.max(0, input.costPerTradeR ?? 0);

  const trades: BacktestTrade[] = [];
  let skippedInvalidStops = 0;
  let equity = initialBalance;
  let peakEquity = initialBalance;
  let maxDrawdownPct = 0;

  const recordEquity = () => {
    if (equity > peakEquity) peakEquity = equity;
    if (peakEquity > 0) {
      const dd = ((peakEquity - equity) / peakEquity) * 100;
      if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    }
  };

  let i = 1;
  while (i < samples.length) {
    const ctxSamples = samples.slice(0, i + 1);
    const price = samples[i]!.price;
    const raw = generateStrategySignals({
      symbol: input.symbol,
      price,
      samples: ctxSamples,
      nowMs: samples[i]!.ts,
      strategies: input.strategies,
    });
    if (!raw.length) { i += 1; continue; }
    const reconciled = reconcileSignals(raw, { minConfidence });
    const approved = reconciled.filter((s) => s.status === 'approved');
    if (!approved.length) { i += 1; continue; }
    // One position at a time: if several strategies approve the same side,
    // take the highest-confidence one deterministically.
    const signal = [...approved].sort((a, b) => b.confidence - a.confidence)[0]!;

    const sl = signal.stopLoss;
    const tp = signal.takeProfit;
    const validStops = sl !== null && tp !== null
      && (signal.side === 'BUY' ? sl < signal.price && tp > signal.price : sl > signal.price && tp < signal.price);
    if (!validStops) { skippedInvalidStops += 1; i += 1; continue; }

    const entryPrice = signal.price;
    const riskDistance = Math.abs(entryPrice - sl!);
    let exitPrice = samples[samples.length - 1]!.price;
    let exitReason: BacktestTrade['exitReason'] = 'end_of_data';
    let exitIndex = samples.length - 1;
    for (let k = i + 1; k < samples.length; k += 1) {
      const p = samples[k]!.price;
      const hitSl = signal.side === 'BUY' ? p <= sl! : p >= sl!;
      const hitTp = signal.side === 'BUY' ? p >= tp! : p <= tp!;
      if (hitSl) { exitPrice = sl!; exitReason = 'stop_loss'; exitIndex = k; break; }
      if (hitTp) { exitPrice = tp!; exitReason = 'take_profit'; exitIndex = k; break; }
    }

    const grossR = signal.side === 'BUY'
      ? (exitPrice - entryPrice) / riskDistance
      : (entryPrice - exitPrice) / riskDistance;
    const resultR = grossR - costPerTradeR;
    const riskAmount = equity * (riskPerTradePct / 100);
    equity += resultR * riskAmount;
    if (equity < 0) equity = 0;
    recordEquity();

    trades.push({
      strategyKey: signal.strategyKey,
      strategyVersion: signal.strategyVersion,
      side: signal.side,
      entryTs: samples[i]!.ts,
      entryPrice,
      stopLoss: sl!,
      takeProfit: tp!,
      exitTs: samples[exitIndex]!.ts,
      exitPrice,
      exitReason,
      resultR: Number(resultR.toFixed(4)),
      confidence: signal.confidence,
    });

    // Resume scanning after the exit sample.
    i = exitIndex + 1;
  }

  const wins = trades.filter((t) => t.resultR > 0).length;
  const losses = trades.filter((t) => t.resultR <= 0).length;
  const netR = trades.reduce((sum, t) => sum + t.resultR, 0);
  const grossProfitR = trades.filter((t) => t.resultR > 0).reduce((sum, t) => sum + t.resultR, 0);
  const grossLossR = Math.abs(trades.filter((t) => t.resultR <= 0).reduce((sum, t) => sum + t.resultR, 0));

  return {
    symbol: input.symbol,
    samplesUsed: samples.length,
    fromTs: samples[0]?.ts ?? null,
    toTs: samples[samples.length - 1]?.ts ?? null,
    strategies: input.strategies.map((s) => ({ key: s.key, version: s.version })),
    minConfidence,
    costPerTradeR,
    trades,
    skippedInvalidStops,
    metrics: {
      trades: trades.length,
      wins,
      losses,
      winRatePct: trades.length ? Number(((wins / trades.length) * 100).toFixed(2)) : null,
      netR: Number(netR.toFixed(4)),
      grossProfitR: Number(grossProfitR.toFixed(4)),
      grossLossR: Number(grossLossR.toFixed(4)),
      profitFactor: grossLossR > 0 ? Number((grossProfitR / grossLossR).toFixed(4)) : null,
      expectancyR: trades.length ? Number((netR / trades.length).toFixed(4)) : null,
      maxDrawdownPct: Number(maxDrawdownPct.toFixed(4)),
      initialBalance,
      finalBalance: Number(equity.toFixed(2)),
      returnPct: Number((((equity - initialBalance) / initialBalance) * 100).toFixed(4)),
    },
    assumptions: [
      'Sample-based replay (no tick path, no broker candles).',
      'Stop-loss assumed first when a sample could touch both levels.',
      'One simulated position at a time; highest-confidence approved signal wins ties.',
      costPerTradeR > 0
        ? `Flat cost of ${costPerTradeR}R deducted per trade (spread/fees proxy).`
        : 'No spread, slippage or commission deducted (costPerTradeR = 0).',
      'Past simulation is not evidence of future profitability.',
    ],
  };
}
