import type { Express } from 'express';
import crypto from 'node:crypto';
import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import { requireAuth } from './adminAuth';
import { ALLOWED_LEVERAGE, contractSizeFor, normalizeClientOrderId, placeTradeOrder, type QuoteLookup } from './tradeControlPlane';
import { normalizeMarketSymbol } from '../src/data/marketSymbols';

/**
 * AxiTrades trading bot.
 *
 * The bot never invents its own execution path: every order it opens goes
 * through `placeTradeOrder` (server/tradeControlPlane.ts) — the same code as
 * the manual order ticket — so account gates, margin checks, quote freshness,
 * SL/TP validation, fills at the server quote and audit logging all apply
 * identically. The bot adds only three things on top of that path:
 *   1. a stored per-customer configuration (this module's table),
 *   2. a deterministic signal evaluation (`evaluateBotDecision`, pure), and
 *   3. a decision audit log (`axi_trading_bot_decisions`).
 *
 * Safety invariants:
 * - Disabled by default; a customer must explicitly enable it.
 * - Demo mode settles only against `demo_balance`; live mode obeys the same
 *   allow_trading / risk-status gates as manual live orders, and refuses to
 *   run on a stale quote (enforced again inside placeTradeOrder).
 * - Every bot order carries a stop loss AND a take profit (percentages of the
 *   fill price, mandatory in the validated config), position/trade caps and a
 *   cooldown are enforced before any order is attempted.
 * - `TRADING_BOT_KILL_SWITCH=true` stops all evaluation immediately.
 * - This automates the customer's own manual-trading rules on AxiTrades'
 *   internal quote feed. It is not MetaTrader execution and it is not a
 *   profit guarantee; the UI says so.
 *
 * Bot v2 risk layer (the classic risk-manager → executor → session split,
 * mapped onto AxiTrades' internal ledger instead of a ccxt exchange):
 * - Risk gates run before any signal: administrator kill switch, per-account
 *   daily-loss limit, and a peak-drawdown kill switch that auto-disables the
 *   bot. The strategy can never override them.
 * - Optional risk-based sizing: % of balance risked per trade converted to
 *   lots from the stop distance (floored to 0.01, capped at BOT_MAX_VOLUME).
 * - Optional trailing stop: the bot only ever tightens the stop on its own
 *   open positions; the trade engine still enforces SL/TP server-side every
 *   pass, independently of the bot process.
 * - Every bot order carries a deterministic window-keyed clientOrderId so a
 *   retried run cannot duplicate a trade (the internal equivalent of an
 *   exchange client-order-id dedupe).
 * - Strategies: momentum, mean reversion, EMA trend and Donchian breakout
 *   (judged on observed price samples), plus secret-protected webhook
 *   signals (POST /api/bot/webhook) for TradingView-style alerts.
 */

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: postgresSsl(), max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  return pool;
}

export function botKillSwitchActive(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TRADING_BOT_KILL_SWITCH === 'true';
}

/** Live bot execution stays disabled until an explicit operator release. */
export function botLiveExecutionEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.TRADING_BOT_LIVE_EXECUTION_ENABLED === 'true';
}

/** Scheduler cadence: how often enabled bots are evaluated on the server clock. */
export function botPollSeconds(env: NodeJS.ProcessEnv = process.env): number {
  return Math.min(600, Math.max(15, Number(env.TRADING_BOT_POLL_SECONDS || 30) || 30));
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export type BotStrategy = 'momentum' | 'mean_reversion' | 'ema_trend' | 'donchian' | 'swing_breakout' | 'webhook';
export type BotMode = 'demo' | 'live';
/** Swing-breakout engines (Scraper-Gold-style): how structure is detected. */
export type SwingEngine = 'A' | 'B' | 'C' | 'D';
/** Swing-breakout profiles: how SL/TP scale off the configured percentages. */
export type SwingProfile = 'fixed_entry' | 'classic' | 'adaptive' | 'wide_exit';

export interface TradingBotConfig {
  enabled: boolean;
  mode: BotMode;
  strategy: BotStrategy;
  /** Primary instrument (mirrors symbols[0]); used for display/webhook defaults. */
  symbol: string;
  /** Every pair the bot evaluates each pass (primary first, max BOT_MAX_SYMBOLS). */
  symbols: string[];
  volume: number;
  leverage: number;
  /** Signal threshold, percent away from the reference price (EMA separation for ema_trend). */
  moveThresholdPct: number;
  stopLossPct: number;
  takeProfitPct: number;
  maxOpenPositions: number;
  maxTradesPerDay: number;
  cooldownMinutes: number;
  /** % of balance risked per trade; 0 = fixed `volume` mode. */
  riskPerTradePct: number;
  /** Stop entries for the day after this % of balance lost today; 0 = off. */
  maxDailyLossPct: number;
  /** Auto-disable the bot this % below its peak balance; 0 = off. */
  maxDrawdownPct: number;
  /** Trail the stop this % behind price (only ever tightens); 0 = off. */
  trailingStopPct: number;
  /** Structure-detection engine for the swing_breakout strategy. */
  swingEngine: SwingEngine;
  /** SL/TP profile for the swing_breakout strategy. */
  swingProfile: SwingProfile;
}

export const DEFAULT_BOT_CONFIG: TradingBotConfig = {
  enabled: false,
  mode: 'demo',
  strategy: 'momentum',
  symbol: 'EURUSD',
  symbols: ['EURUSD'],
  volume: 0.01,
  leverage: 100,
  moveThresholdPct: 0.08,
  stopLossPct: 0.5,
  takeProfitPct: 1,
  maxOpenPositions: 1,
  maxTradesPerDay: 10,
  cooldownMinutes: 5,
  riskPerTradePct: 0,
  maxDailyLossPct: 0,
  maxDrawdownPct: 0,
  trailingStopPct: 0,
  swingEngine: 'A',
  swingProfile: 'classic',
};

/** Hard ceiling for bot volume, far below the terminal's manual maximum. */
export const BOT_MAX_VOLUME = 1;

/** Max pairs one bot watches per pass (each pass evaluates/loads per pair). */
export const BOT_MAX_SYMBOLS = 6;

/**
 * Pairs a bot run evaluates: the customer's selected list (primary first).
 * Webhook bots only ever act on explicit signals for their primary pair, so
 * scheduler passes stay single-pair for them.
 */
export function botSymbolsOf(config: TradingBotConfig): string[] {
  if (config.strategy === 'webhook') return [config.symbol];
  const deduped = [...new Set((config.symbols || []).map((s) => normalizeMarketSymbol(String(s))).filter(Boolean))];
  const list = deduped.slice(0, BOT_MAX_SYMBOLS);
  return list.length ? list : [config.symbol];
}

const BOT_STRATEGIES: readonly BotStrategy[] = ['momentum', 'mean_reversion', 'ema_trend', 'donchian', 'swing_breakout', 'webhook'];

export const SWING_PROFILE_IDS: readonly SwingProfile[] = ['fixed_entry', 'classic', 'adaptive', 'wide_exit'];

/**
 * Engine presets for the sample-based structure detector (the bot observes
 * tick prices; there are no H1/M15 candles here, so engines differ in swing
 * "wing" size, how many recent samples count as structure, the trigger
 * buffer through a level, and — Engine B — an arms-only session window).
 * Engine B's 01:15–22:15 window is evaluated in UTC because this engine has
 * no broker server time.
 */
export const SWING_ENGINES: Record<SwingEngine, {
  label: string;
  wing: number;
  lookback: number;
  minSamples: number;
  bufferMultiplier: number;
  sessionWindowUtc?: { startMinutes: number; endMinutes: number };
  blurb: string;
}> = {
  A: {
    label: 'Engine A — short-term structure',
    wing: 2, lookback: 60, minSamples: 21, bufferMultiplier: 1,
    blurb: 'Fast, short-term structure from the most recent prices. Arms most often; best for active symbols.',
  },
  B: {
    label: 'Engine B — session breakout',
    wing: 2, lookback: 120, minSamples: 21, bufferMultiplier: 1,
    sessionWindowUtc: { startMinutes: 75, endMinutes: 22 * 60 + 15 },
    blurb: 'Session breakout: structure is only armed between 01:15 and 22:15 UTC; armed orders are cancelled outside the window.',
  },
  C: {
    label: 'Engine C — medium swing',
    wing: 3, lookback: 200, minSamples: 27, bufferMultiplier: 1,
    blurb: 'Medium swing structure over a longer price history — fewer, stronger levels.',
  },
  D: {
    label: 'Engine D — major structure',
    wing: 3, lookback: 400, minSamples: 27, bufferMultiplier: 1.5,
    blurb: 'Major structure only, with a wider entry buffer through the level. Rare but significant breakouts.',
  },
};

/** SL/TP scaling per profile, applied on top of the configured percentages. */
export const SWING_PROFILES: Record<SwingProfile, {
  label: string;
  stopLossScale: number;
  takeProfitScale: number;
  blurb: string;
}> = {
  fixed_entry: {
    label: 'Fixed Entry',
    stopLossScale: 1, takeProfitScale: 1,
    blurb: 'Exactly your configured stop-loss and take-profit percentages — nothing scaled.',
  },
  classic: {
    label: 'Classic',
    stopLossScale: 1, takeProfitScale: 1.5,
    blurb: 'The reference EA main-signal profile: your stop loss, with the take profit stretched 1.5×.',
  },
  adaptive: {
    label: 'Adaptive',
    stopLossScale: 0.8, takeProfitScale: 2,
    blurb: 'Tighter stop (0.8×) and a doubled take profit (2×) — smaller risk per breakout, larger target.',
  },
  wide_exit: {
    label: 'Wide Exit',
    stopLossScale: 1.25, takeProfitScale: 2.5,
    blurb: 'Widest exits: stop padded 1.25× and take profit stretched 2.5× for trending breakouts.',
  },
};

function numInRange(value: unknown, fallback: number, min: number, max: number): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : (value === undefined ? fallback : null);
}

/**
 * Merge `raw` over `base` and validate every field the bot will act on.
 * Anything out of range is rejected (never silently clamped into a trade).
 */
export function validateBotConfig(
  raw: Record<string, unknown>,
  base: TradingBotConfig = DEFAULT_BOT_CONFIG,
): { ok: true; config: TradingBotConfig } | { ok: false; error: string } {
  const merged: Record<string, unknown> = { ...base, ...raw };

  const mode = String(merged.mode || 'demo');
  if (mode !== 'demo' && mode !== 'live') return { ok: false, error: 'Bot mode must be "demo" or "live".' };

  const strategy = String(merged.strategy || 'momentum');
  if (!(BOT_STRATEGIES as readonly string[]).includes(strategy)) {
    return { ok: false, error: 'Bot strategy must be "momentum", "mean_reversion", "ema_trend", "donchian", "swing_breakout" or "webhook".' };
  }

  // Watched pairs: an explicit symbols list wins; a lone symbol sets a
  // single-pair watch; otherwise the stored selection carries over.
  const symbolCandidates: unknown[] = Array.isArray(raw.symbols)
    ? raw.symbols
    : ('symbol' in raw && raw.symbol !== undefined)
      ? [raw.symbol]
      : [base.symbol, ...(Array.isArray(base.symbols) ? base.symbols : [])];
  const symbols = [...new Set(symbolCandidates.map((s) => normalizeMarketSymbol(String(s || '').trim().slice(0, 24))).filter(Boolean))];
  if (!symbols.length) return { ok: false, error: 'Select a valid instrument for the bot.' };
  if (symbols.length > BOT_MAX_SYMBOLS) return { ok: false, error: `The bot can watch at most ${BOT_MAX_SYMBOLS} pairs at once.` };
  const symbol = symbols[0];

  const volume = numInRange(merged.volume, base.volume, 0.01, BOT_MAX_VOLUME);
  if (volume === null) return { ok: false, error: `Bot volume must be between 0.01 and ${BOT_MAX_VOLUME} lots.` };

  const leverage = Number(merged.leverage);
  if (!ALLOWED_LEVERAGE.has(leverage)) return { ok: false, error: 'Unsupported bot leverage for this account type.' };

  const moveThresholdPct = numInRange(merged.moveThresholdPct, base.moveThresholdPct, 0.01, 5);
  if (moveThresholdPct === null) return { ok: false, error: 'Move threshold must be between 0.01% and 5%.' };

  const stopLossPct = numInRange(merged.stopLossPct, base.stopLossPct, 0.05, 10);
  if (stopLossPct === null) return { ok: false, error: 'Stop loss must be between 0.05% and 10% of price.' };

  const takeProfitPct = numInRange(merged.takeProfitPct, base.takeProfitPct, 0.05, 20);
  if (takeProfitPct === null) return { ok: false, error: 'Take profit must be between 0.05% and 20% of price.' };

  const maxOpenPositions = Number(merged.maxOpenPositions);
  if (!Number.isInteger(maxOpenPositions) || maxOpenPositions < 1 || maxOpenPositions > 5) {
    return { ok: false, error: 'Maximum open positions must be between 1 and 5.' };
  }

  const maxTradesPerDay = Number(merged.maxTradesPerDay);
  if (!Number.isInteger(maxTradesPerDay) || maxTradesPerDay < 1 || maxTradesPerDay > 50) {
    return { ok: false, error: 'Maximum bot trades per day must be between 1 and 50.' };
  }

  const cooldownMinutes = Number(merged.cooldownMinutes);
  if (!Number.isInteger(cooldownMinutes) || cooldownMinutes < 0 || cooldownMinutes > 1440) {
    return { ok: false, error: 'Cooldown must be between 0 and 1440 minutes.' };
  }

  const riskPerTradePct = numInRange(merged.riskPerTradePct, base.riskPerTradePct, 0, 5);
  if (riskPerTradePct === null) return { ok: false, error: 'Risk per trade must be between 0% (fixed volume) and 5% of balance.' };

  const maxDailyLossPct = numInRange(merged.maxDailyLossPct, base.maxDailyLossPct, 0, 20);
  if (maxDailyLossPct === null) return { ok: false, error: 'Max daily loss must be between 0% (off) and 20% of balance.' };

  const maxDrawdownPct = numInRange(merged.maxDrawdownPct, base.maxDrawdownPct, 0, 50);
  if (maxDrawdownPct === null) return { ok: false, error: 'Max drawdown must be between 0% (off) and 50% of peak balance.' };

  const trailingStopPct = numInRange(merged.trailingStopPct, base.trailingStopPct, 0, 10);
  if (trailingStopPct === null) return { ok: false, error: 'Trailing stop must be between 0% (off) and 10% of price.' };

  const swingEngine = String(merged.swingEngine || 'A').trim().toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(swingEngine)) {
    return { ok: false, error: 'Swing engine must be "A", "B", "C" or "D".' };
  }
  const swingProfile = String(merged.swingProfile || 'classic');
  if (!(SWING_PROFILE_IDS as readonly string[]).includes(swingProfile)) {
    return { ok: false, error: 'Swing profile must be "fixed_entry", "classic", "adaptive" or "wide_exit".' };
  }

  return {
    ok: true,
    config: {
      enabled: merged.enabled === true,
      mode: mode as BotMode,
      strategy: strategy as BotStrategy,
      symbol,
      symbols,
      volume,
      leverage,
      moveThresholdPct,
      stopLossPct,
      takeProfitPct,
      maxOpenPositions,
      maxTradesPerDay,
      cooldownMinutes,
      riskPerTradePct,
      maxDailyLossPct,
      maxDrawdownPct,
      trailingStopPct,
      swingEngine: swingEngine as SwingEngine,
      swingProfile: swingProfile as SwingProfile,
    },
  };
}

/**
 * Whether saving `next` should clear the persisted drawdown peak. The peak
 * is tracked against the balance of the mode the bot trades in, so it must
 * reset when (a) a stopped bot is manually (re)started — otherwise a bot the
 * drawdown guard stopped would re-trip instantly because the balance is
 * still below the old peak floor — and (b) the mode changes, because demo
 * and live balances differ wildly (a 100,000 demo peak would instantly trip
 * the guard against a small live balance). The next run reseeds the peak
 * from the current balance.
 */
export function shouldResetBotPeak(existing: TradingBotConfig, next: TradingBotConfig): boolean {
  return next.mode !== existing.mode || (next.enabled && !existing.enabled);
}

// ---------------------------------------------------------------------------
// Price samples + signal evaluation (pure, unit-testable)
// ---------------------------------------------------------------------------

export interface PriceSample { ts: number; price: number }

const SAMPLE_WINDOW_MS = 15 * 60 * 1000;
// ~20 min at the 2s feed tick; the 15-minute window above binds first.
const MAX_SAMPLES_PER_SYMBOL = 600;
/** Momentum needs a reference price at least this old. */
const MOMENTUM_REFERENCE_MIN_AGE_MS = 20_000;

const samplesBySymbol = new Map<string, PriceSample[]>();

export function observePriceSample(symbol: string, price: number, now: Date = new Date()): void {
  const key = normalizeMarketSymbol(symbol);
  if (!key || !Number.isFinite(price) || price <= 0) return;
  const ts = now.getTime();
  const list = samplesBySymbol.get(key) || [];
  list.push({ ts, price });
  const cutoff = ts - SAMPLE_WINDOW_MS;
  while (list.length && list[0].ts < cutoff) list.shift();
  while (list.length > MAX_SAMPLES_PER_SYMBOL) list.shift();
  samplesBySymbol.set(key, list);
}

export function priceSamplesFor(symbol: string): PriceSample[] {
  return [...(samplesBySymbol.get(normalizeMarketSymbol(symbol)) || [])];
}

export function clearPriceSamples(): void {
  samplesBySymbol.clear();
}

export interface BotPendingStopLeg {
  side: 'BUY' | 'SELL';
  triggerPrice: number;
  stopLoss: number;
  takeProfit: number;
  volume: number;
}

export type BotDecision =
  | { action: 'skip'; reason: string; disableBot?: boolean; cancelSwingBracket?: boolean }
  | { action: 'open'; side: 'BUY' | 'SELL'; price: number; stopLoss: number; takeProfit: number; volume: number; reason: string; pendingStops?: BotPendingStopLeg[] };

export interface BotDecisionContext {
  config: TradingBotConfig;
  quote?: { price?: number; stale?: boolean } | null;
  samples: PriceSample[];
  openPositions: Array<{ symbol: string; side: string }>;
  botTradesToday: number;
  lastBotOpenAt: Date | null;
  user: { allow_trading?: boolean | null; risk_status?: string | null } | null;
  killSwitch: boolean;
  now: Date;
  /** Mode-matched account balance for the risk layer; null = unavailable. */
  accountBalance?: number | null;
  /** Highest mode-matched balance the bot has observed (drawdown guard). */
  peakBalance?: number | null;
  /** Realised PnL today from closed bot trades in this mode. */
  botDailyRealizedPnl?: number | null;
  /** Contract size for the configured symbol (risk-based sizing). */
  contractSize?: number;
}

function roundPrice(value: number): number {
  return Number(value.toPrecision(8));
}

/** EMA series over `values`; entries before the seed window are null. */
export function emaSeries(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = values.map(() => null);
  if (period < 1 || values.length < period) return out;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((sum, v) => sum + v, 0) / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

/**
 * Next stop after trailing by `trailingPct` behind price. Only ever moves
 * the stop toward profit (up for longs, down for shorts) — never loosens.
 */
export function trailedStopPrice(side: string, currentStop: number | null, price: number, trailingPct: number): number | null {
  if (currentStop === null || !Number.isFinite(currentStop) || !(price > 0) || !(trailingPct > 0)) return currentStop;
  if (String(side).toUpperCase() === 'BUY') {
    return roundPrice(Math.max(currentStop, price * (1 - trailingPct / 100)));
  }
  return roundPrice(Math.min(currentStop, price * (1 + trailingPct / 100)));
}

/**
 * Deterministic idempotency key for one bot signal window. A retried run in
 * the same window (double-click, scheduler/manual overlap, lost response)
 * dedupes in placeTradeOrder instead of placing a second trade.
 */
export function botWindowClientOrderId(userId: string, symbol: string, side: string, now: Date, cooldownMinutes: number): string {
  const windowMs = Math.max(1, cooldownMinutes) * 60_000;
  const bucket = Math.floor(now.getTime() / windowMs);
  return `bot:${userId}:${symbol}:${String(side).toUpperCase()}:${bucket}`.slice(0, 64);
}

/**
 * Risk-manager gates that run before any signal is considered — the strategy
 * cannot override them. Returns a skip decision, or null when trading may
 * proceed to signal evaluation. Shared by the evaluator and the webhook path.
 */
function preSignalSkip(ctx: BotDecisionContext): BotDecision | null {
  const { config } = ctx;
  const skip = (reason: string): BotDecision => ({ action: 'skip', reason });

  if (ctx.killSwitch) return skip('Trading bot execution is disabled by the administrator kill switch.');
  if (!config.enabled) return skip('Bot is stopped. Enable it to start automated trading.');

  if (config.mode === 'live') {
    if (!botLiveExecutionEnabled()) return skip('Live bot execution is disabled by the administrator. Demo mode remains available.');
    if (!ctx.user) return skip('Account not found.');
    if (ctx.user.allow_trading === false || String(ctx.user.risk_status || '').toUpperCase() === 'RESTRICTED') {
      return skip('Live bot trading is not enabled for this account.');
    }
  }

  if (config.maxDrawdownPct > 0 && ctx.peakBalance != null && ctx.accountBalance != null && ctx.peakBalance > 0) {
    const floor = ctx.peakBalance * (1 - config.maxDrawdownPct / 100);
    if (ctx.accountBalance <= floor) {
      return {
        action: 'skip',
        disableBot: true,
        reason: `Drawdown kill switch: the balance (${ctx.accountBalance.toFixed(2)}) is at least ${config.maxDrawdownPct}% below its peak (${ctx.peakBalance.toFixed(2)}). The bot has been stopped automatically — review your positions, then re-enable it manually if you wish.`,
      };
    }
  }

  if (config.maxDailyLossPct > 0 && ctx.botDailyRealizedPnl != null && ctx.accountBalance != null && ctx.accountBalance > 0) {
    const limitUsd = (config.maxDailyLossPct / 100) * ctx.accountBalance;
    if (ctx.botDailyRealizedPnl <= -limitUsd) {
      return skip(`Daily loss limit reached: bot trades are down ${Math.abs(ctx.botDailyRealizedPnl).toFixed(2)} today (limit ${config.maxDailyLossPct}% of balance). No new bot trades today.`);
    }
  }

  return null;
}

/**
 * Shared tail for every entry path (built-in strategies and webhooks):
 * position/daily/cooldown/pyramid caps first, then mandatory SL/TP levels,
 * then sizing — fixed volume, or risk-% of balance converted to lots from
 * the stop distance (floored to the 0.01 lot step, capped at BOT_MAX_VOLUME).
 */
/**
 * SL/TP levels and volume for one entry anchored at `anchorPrice` — the
 * current price for market entries, the trigger price for pending stops.
 * Mandatory stop-loss/take-profit come from the config percentages; sizing
 * is the fixed config volume or the risk-% conversion.
 */
function computeBotOrderLevels(
  ctx: BotDecisionContext,
  side: 'BUY' | 'SELL',
  anchorPrice: number,
  scale?: { stopLoss: number; takeProfit: number },
): { stopLoss: number; takeProfit: number; volume: number; sizingNote: string } | { skipReason: string } {
  const { config } = ctx;
  const slPct = config.stopLossPct * (scale?.stopLoss ?? 1);
  const tpPct = config.takeProfitPct * (scale?.takeProfit ?? 1);
  const stopLoss = roundPrice(side === 'BUY' ? anchorPrice * (1 - slPct / 100) : anchorPrice * (1 + slPct / 100));
  const takeProfit = roundPrice(side === 'BUY' ? anchorPrice * (1 + tpPct / 100) : anchorPrice * (1 - tpPct / 100));

  let volume = config.volume;
  let sizingNote = '';
  if (config.riskPerTradePct > 0) {
    const balance = ctx.accountBalance;
    const contractSize = Number(ctx.contractSize || 0);
    if (balance == null || !Number.isFinite(balance) || balance <= 0 || !(contractSize > 0)) {
      return { skipReason: 'Risk-based sizing unavailable: the account balance could not be loaded, so no order was placed.' };
    }
    const distance = Math.abs(anchorPrice - stopLoss);
    if (!(distance > 0)) return { skipReason: 'Risk-based sizing unavailable: the stop distance is zero.' };
    const riskUsd = balance * (config.riskPerTradePct / 100);
    let sized = Math.floor((riskUsd / (distance * contractSize)) * 100) / 100;
    if (sized < 0.01) {
      return { skipReason: `Risk-based size would be ${sized.toFixed(2)} lots — below the 0.01 lot minimum at this stop distance. No order placed.` };
    }
    let cappedNote = '';
    if (sized > BOT_MAX_VOLUME) {
      sized = BOT_MAX_VOLUME;
      cappedNote = ` Size capped at the ${BOT_MAX_VOLUME} lot bot maximum.`;
    }
    volume = sized;
    sizingNote = ` Risk sizing: ${config.riskPerTradePct}% of balance (${riskUsd.toFixed(2)}) at risk → ${volume} lots.${cappedNote}`;
  }
  return { stopLoss, takeProfit, volume, sizingNote };
}

function finalizeBotDecision(ctx: BotDecisionContext, side: 'BUY' | 'SELL', price: number, reason: string): BotDecision {
  const { config, now } = ctx;
  const skip = (r: string): BotDecision => ({ action: 'skip', reason: r });

  if (ctx.openPositions.length >= config.maxOpenPositions) {
    return skip(`Maximum open positions reached (${config.maxOpenPositions}). The bot will not open another trade.`);
  }
  if (ctx.botTradesToday >= config.maxTradesPerDay) {
    return skip(`Daily bot trade limit reached (${config.maxTradesPerDay}).`);
  }
  if (ctx.lastBotOpenAt && config.cooldownMinutes > 0) {
    const elapsedMinutes = (now.getTime() - ctx.lastBotOpenAt.getTime()) / 60000;
    if (elapsedMinutes < config.cooldownMinutes) {
      return skip(`Cooldown active: the last bot trade was ${Math.max(0, Math.floor(elapsedMinutes))} minutes ago (cooldown ${config.cooldownMinutes} minutes).`);
    }
  }
  const sameSideOpen = ctx.openPositions.some(
    (p) => normalizeMarketSymbol(p.symbol) === config.symbol && String(p.side).toUpperCase() === side,
  );
  if (sameSideOpen) return skip(`A ${side} position on ${config.symbol} is already open.`);

  const levels = computeBotOrderLevels(ctx, side, price);
  if ('skipReason' in levels) return skip(levels.skipReason);
  return { action: 'open', side, price, stopLoss: levels.stopLoss, takeProfit: levels.takeProfit, volume: levels.volume, reason: reason + levels.sizingNote };
}

export interface SwingBracketLevels {
  /** Nearest unbroken swing high above the current price. */
  swingHigh: number | null;
  /** Nearest unbroken swing low below the current price. */
  swingLow: number | null;
  /** Buy Stop trigger: swing high plus a small entry buffer. */
  buyTrigger: number | null;
  /** Sell Stop trigger: swing low minus the same buffer. */
  sellTrigger: number | null;
}

/**
 * Structure levels from observed prices: a sample is a swing high when it is
 * the maximum of its `wing`-neighbourhood (and strictly above its left
 * neighbour, so flat stretches cannot repeat the same level), likewise for
 * swing lows. The armed triggers are the nearest *unbroken* levels — the
 * lowest swing high still above price and the highest swing low still below
 * it — offset by a small buffer so the stop sits just through the level.
 */
export function findSwingBracket(samples: PriceSample[], price: number, wing = 2, lookback = 120, bufferMultiplier = 1): SwingBracketLevels {
  const values = [...samples]
    .sort((a, b) => a.ts - b.ts)
    .filter((sample) => sample.price > 0)
    .slice(-lookback)
    .map((sample) => sample.price);
  const highs: number[] = [];
  const lows: number[] = [];
  for (let i = wing; i < values.length - wing; i += 1) {
    const value = values[i];
    let isHigh = value > values[i - 1];
    let isLow = value < values[i - 1];
    for (let j = i - wing; j <= i + wing && (isHigh || isLow); j += 1) {
      if (j === i) continue;
      if (values[j] > value) isHigh = false;
      if (values[j] < value) isLow = false;
    }
    if (isHigh) highs.push(value);
    if (isLow) lows.push(value);
  }
  const overhead = highs.filter((high) => high > price);
  const below = lows.filter((low) => low < price);
  const swingHigh = overhead.length ? Math.min(...overhead) : null;
  const swingLow = below.length ? Math.max(...below) : null;
  const buffer = price * 0.0002 * bufferMultiplier;
  return {
    swingHigh,
    swingLow,
    buyTrigger: swingHigh !== null ? roundPrice(swingHigh + buffer) : null,
    sellTrigger: swingLow !== null ? roundPrice(swingLow - buffer) : null,
  };
}

export function evaluateBotDecision(ctx: BotDecisionContext): BotDecision {
  const { config, now } = ctx;
  const skip = (reason: string): BotDecision => ({ action: 'skip', reason });

  const gate = preSignalSkip(ctx);
  if (gate) return gate;

  const price = Number(ctx.quote?.price);
  if (!ctx.quote || !Number.isFinite(price) || price <= 0) {
    return skip(`No live price is available for ${config.symbol}.`);
  }
  if (config.mode === 'live' && ctx.quote.stale) {
    return skip(`The market feed for ${config.symbol} is stale.`);
  }

  const samples = [...ctx.samples].sort((a, b) => a.ts - b.ts).filter((s) => s.price > 0);
  let side: 'BUY' | 'SELL' | null = null;
  let reason = '';

  if (config.strategy === 'momentum') {
    const reference = [...samples].reverse().find((s) => now.getTime() - s.ts >= MOMENTUM_REFERENCE_MIN_AGE_MS);
    if (!reference) return skip('Insufficient price history yet — the bot needs at least 20 seconds of observed prices before it can judge momentum.');
    const changePct = ((price - reference.price) / reference.price) * 100;
    if (changePct >= config.moveThresholdPct) {
      side = 'BUY';
      reason = `Momentum: ${config.symbol} rose ${changePct.toFixed(3)}% from the ${Math.round((now.getTime() - reference.ts) / 1000)}s reference price, meeting the ${config.moveThresholdPct}% threshold.`;
    } else if (changePct <= -config.moveThresholdPct) {
      side = 'SELL';
      reason = `Momentum: ${config.symbol} fell ${Math.abs(changePct).toFixed(3)}% from the ${Math.round((now.getTime() - reference.ts) / 1000)}s reference price, meeting the ${config.moveThresholdPct}% threshold.`;
    } else {
      return skip(`No momentum signal: ${config.symbol} moved ${changePct.toFixed(3)}% from the reference price (threshold ${config.moveThresholdPct}%).`);
    }
  } else if (config.strategy === 'mean_reversion') {
    if (samples.length < 5) return skip('Insufficient price history yet — the bot needs at least 5 observed prices before it can judge mean reversion.');
    const average = samples.reduce((sum, s) => sum + s.price, 0) / samples.length;
    const deviationPct = ((price - average) / average) * 100;
    if (deviationPct >= config.moveThresholdPct) {
      side = 'SELL';
      reason = `Mean reversion: ${config.symbol} is ${deviationPct.toFixed(3)}% above its ${samples.length}-sample average, meeting the ${config.moveThresholdPct}% threshold.`;
    } else if (deviationPct <= -config.moveThresholdPct) {
      side = 'BUY';
      reason = `Mean reversion: ${config.symbol} is ${Math.abs(deviationPct).toFixed(3)}% below its ${samples.length}-sample average, meeting the ${config.moveThresholdPct}% threshold.`;
    } else {
      return skip(`No mean-reversion signal: ${config.symbol} is ${deviationPct.toFixed(3)}% from its average (threshold ${config.moveThresholdPct}%).`);
    }
  } else if (config.strategy === 'ema_trend') {
    if (samples.length < 30) return skip('Insufficient price history yet — the EMA trend strategy needs at least 30 observed prices.');
    const values = samples.map((s) => s.price);
    const fast = emaSeries(values, 12);
    const slow = emaSeries(values, 26);
    const last = values.length - 1;
    const f = fast[last];
    const s = slow[last];
    const pf = fast[last - 1];
    const ps = slow[last - 1];
    if (f === null || s === null || pf === null || ps === null) {
      return skip('Insufficient price history yet — the EMA trend strategy needs more observed prices.');
    }
    const separationPct = (Math.abs(f - s) / s) * 100;
    if (separationPct < config.moveThresholdPct) {
      return skip(`No EMA trend signal: the fast and slow EMAs are only ${separationPct.toFixed(3)}% apart (minimum ${config.moveThresholdPct}%).`);
    }
    if (pf <= ps && f > s && price > s) {
      side = 'BUY';
      reason = `EMA trend: the fast EMA crossed above the slow EMA with price above the slow EMA (${separationPct.toFixed(3)}% separation).`;
    } else if (pf >= ps && f < s && price < s) {
      side = 'SELL';
      reason = `EMA trend: the fast EMA crossed below the slow EMA with price below the slow EMA (${separationPct.toFixed(3)}% separation).`;
    } else {
      return skip(`No EMA trend signal: no fresh EMA crossover on ${config.symbol} yet.`);
    }
  } else if (config.strategy === 'donchian') {
    if (samples.length < 21) return skip('Insufficient price history yet — the Donchian strategy needs at least 21 observed prices.');
    const prior = samples.slice(0, -1).slice(-20);
    const high = Math.max(...prior.map((s) => s.price));
    const low = Math.min(...prior.map((s) => s.price));
    if (price > high) {
      side = 'BUY';
      reason = `Donchian breakout: ${config.symbol} broke above its ${prior.length}-sample high (${high}).`;
    } else if (price < low) {
      side = 'SELL';
      reason = `Donchian breakout: ${config.symbol} broke below its ${prior.length}-sample low (${low}).`;
    } else {
      return skip(`No Donchian signal: ${config.symbol} is still inside its ${prior.length}-sample range (${low}–${high}).`);
    }
  } else if (config.strategy === 'swing_breakout') {
    // Scrap-style structure breakout: arm pending Buy/Sell Stops just beyond
    // the nearest unbroken swing levels. Nothing opens until price trades
    // through a level; the bracket is refreshed (and stale legs cancelled)
    // by the runner on each pass.
    const engine = SWING_ENGINES[config.swingEngine] || SWING_ENGINES.A;
    const profile = SWING_PROFILES[config.swingProfile] || SWING_PROFILES.classic;
    if (samples.length < engine.minSamples) return skip(`Insufficient price history yet — the swing breakout strategy (Engine ${config.swingEngine}) needs at least ${engine.minSamples} observed prices to identify swing structure.`);
    if (engine.sessionWindowUtc) {
      const minutesUtc = now.getUTCHours() * 60 + now.getUTCMinutes();
      const { startMinutes, endMinutes } = engine.sessionWindowUtc;
      if (minutesUtc < startMinutes || minutesUtc >= endMinutes) {
        return { action: 'skip', cancelSwingBracket: true, reason: `Engine B session window (01:15–22:15 UTC) is closed right now, so no breakout orders are armed and any resting ones were cancelled.` };
      }
    }
    const bracket = findSwingBracket(samples, price, engine.wing, engine.lookback, engine.bufferMultiplier);
    const sameSideOpen = (legSide: 'BUY' | 'SELL') => ctx.openPositions.some(
      (p) => normalizeMarketSymbol(p.symbol) === config.symbol && String(p.side).toUpperCase() === legSide,
    );
    const wanted: Array<{ side: 'BUY' | 'SELL'; triggerPrice: number }> = [];
    if (bracket.buyTrigger !== null && !sameSideOpen('BUY')) wanted.push({ side: 'BUY', triggerPrice: bracket.buyTrigger });
    if (bracket.sellTrigger !== null && !sameSideOpen('SELL')) wanted.push({ side: 'SELL', triggerPrice: bracket.sellTrigger });
    if (!wanted.length) {
      const structure = bracket.swingHigh !== null || bracket.swingLow !== null
        ? ` (nearest unbroken swing high ${bracket.swingHigh}, swing low ${bracket.swingLow})`
        : '';
      return skip(`No breakout trigger armed on ${config.symbol}: price (${price}) has no unbroken swing level reachable right now${structure}, or a same-side position is already open.`);
    }
    if (ctx.openPositions.length >= config.maxOpenPositions) {
      return { action: 'skip', cancelSwingBracket: true, reason: `Maximum open positions reached (${config.maxOpenPositions}). Any armed breakout orders were cancelled.` };
    }
    if (ctx.botTradesToday >= config.maxTradesPerDay) {
      return { action: 'skip', cancelSwingBracket: true, reason: `Daily bot trade limit reached (${config.maxTradesPerDay}). Any armed breakout orders were cancelled.` };
    }
    const pendingStops: BotPendingStopLeg[] = [];
    let sizingNotes = '';
    for (const leg of wanted) {
      const levels = computeBotOrderLevels(ctx, leg.side, leg.triggerPrice, { stopLoss: profile.stopLossScale, takeProfit: profile.takeProfitScale });
      if ('skipReason' in levels) return skip(levels.skipReason);
      pendingStops.push({ side: leg.side, triggerPrice: leg.triggerPrice, stopLoss: levels.stopLoss, takeProfit: levels.takeProfit, volume: levels.volume });
      sizingNotes += levels.sizingNote;
    }
    const first = pendingStops[0];
    const describe = pendingStops.map((l) => `${l.side} Stop @ ${l.triggerPrice} (SL ${l.stopLoss} / TP ${l.takeProfit})`).join('; ');
    return {
      action: 'open',
      side: first.side,
      price: first.triggerPrice,
      stopLoss: first.stopLoss,
      takeProfit: first.takeProfit,
      volume: first.volume,
      reason: `Swing breakout bracket armed (Engine ${config.swingEngine} · Profile ${profile.label}) on ${config.symbol} at ${price}: ${describe}.${sizingNotes}`,
      pendingStops,
    };
  } else {
    // webhook strategy: entries only ever arrive via POST /api/bot/webhook.
    return skip('Bot is waiting for a TradingView webhook signal. Send signals to POST /api/bot/webhook with your bot running in Webhook mode.');
  }

  if (!side) return skip('No trading signal.');
  return finalizeBotDecision(ctx, side, price, reason);
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const d = db();
    if (!d) return;
    await d.query(`
      CREATE TABLE IF NOT EXISTS axi_trading_bot_configs(
        user_id TEXT PRIMARY KEY,
        user_email TEXT NOT NULL DEFAULT '',
        enabled BOOLEAN NOT NULL DEFAULT FALSE,
        mode TEXT NOT NULL DEFAULT 'demo',
        strategy TEXT NOT NULL DEFAULT 'momentum',
        symbol TEXT NOT NULL DEFAULT 'EURUSD',
        symbols TEXT NOT NULL DEFAULT '',
        volume NUMERIC(18,8) NOT NULL DEFAULT 0.01,
        leverage INTEGER NOT NULL DEFAULT 100,
        move_threshold_pct NUMERIC(18,8) NOT NULL DEFAULT 0.08,
        stop_loss_pct NUMERIC(18,8) NOT NULL DEFAULT 0.5,
        take_profit_pct NUMERIC(18,8) NOT NULL DEFAULT 1,
        max_open_positions INTEGER NOT NULL DEFAULT 1,
        max_trades_per_day INTEGER NOT NULL DEFAULT 10,
        cooldown_minutes INTEGER NOT NULL DEFAULT 5,
        risk_per_trade_pct NUMERIC(18,8) NOT NULL DEFAULT 0,
        max_daily_loss_pct NUMERIC(18,8) NOT NULL DEFAULT 0,
        max_drawdown_pct NUMERIC(18,8) NOT NULL DEFAULT 0,
        trailing_stop_pct NUMERIC(18,8) NOT NULL DEFAULT 0,
        swing_engine TEXT NOT NULL DEFAULT 'A',
        swing_profile TEXT NOT NULL DEFAULT 'classic',
        peak_balance NUMERIC(20,8),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS risk_per_trade_pct NUMERIC(18,8) NOT NULL DEFAULT 0;
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS max_daily_loss_pct NUMERIC(18,8) NOT NULL DEFAULT 0;
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS max_drawdown_pct NUMERIC(18,8) NOT NULL DEFAULT 0;
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS trailing_stop_pct NUMERIC(18,8) NOT NULL DEFAULT 0;
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS swing_engine TEXT NOT NULL DEFAULT 'A';
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS swing_profile TEXT NOT NULL DEFAULT 'classic';
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS peak_balance NUMERIC(20,8);
      ALTER TABLE axi_trading_bot_configs ADD COLUMN IF NOT EXISTS symbols TEXT NOT NULL DEFAULT '';
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'axi_trade_positions') THEN
          ALTER TABLE axi_trade_positions ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'terminal';
        END IF;
      END $$;
      CREATE TABLE IF NOT EXISTS axi_trading_bot_decisions(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        symbol TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL,
        side TEXT,
        price NUMERIC(20,8),
        reason TEXT NOT NULL DEFAULT '',
        trade_id TEXT,
        execution_status INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS axi_bot_decisions_user_idx ON axi_trading_bot_decisions(user_id, created_at DESC);
    `);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

function shapeConfig(row: any): TradingBotConfig {
  const parsedSymbols = [...new Set(
    String(row.symbols || '').split(',').map((s) => normalizeMarketSymbol(s.trim())).filter(Boolean),
  )].slice(0, BOT_MAX_SYMBOLS);
  const symbol = parsedSymbols[0] || String(row.symbol || DEFAULT_BOT_CONFIG.symbol);
  return {
    enabled: Boolean(row.enabled),
    mode: row.mode === 'live' ? 'live' : 'demo',
    strategy: (BOT_STRATEGIES as readonly string[]).includes(row.strategy) ? row.strategy : 'momentum',
    symbol,
    symbols: parsedSymbols.length ? parsedSymbols : [symbol],
    volume: Number(row.volume || DEFAULT_BOT_CONFIG.volume),
    leverage: Number(row.leverage || DEFAULT_BOT_CONFIG.leverage),
    moveThresholdPct: Number(row.move_threshold_pct ?? DEFAULT_BOT_CONFIG.moveThresholdPct),
    stopLossPct: Number(row.stop_loss_pct ?? DEFAULT_BOT_CONFIG.stopLossPct),
    takeProfitPct: Number(row.take_profit_pct ?? DEFAULT_BOT_CONFIG.takeProfitPct),
    maxOpenPositions: Number(row.max_open_positions || DEFAULT_BOT_CONFIG.maxOpenPositions),
    maxTradesPerDay: Number(row.max_trades_per_day || DEFAULT_BOT_CONFIG.maxTradesPerDay),
    cooldownMinutes: Number(row.cooldown_minutes ?? DEFAULT_BOT_CONFIG.cooldownMinutes),
    riskPerTradePct: Number(row.risk_per_trade_pct ?? 0),
    maxDailyLossPct: Number(row.max_daily_loss_pct ?? 0),
    maxDrawdownPct: Number(row.max_drawdown_pct ?? 0),
    trailingStopPct: Number(row.trailing_stop_pct ?? 0),
    swingEngine: (['A', 'B', 'C', 'D'] as const).includes(row.swing_engine) ? row.swing_engine : DEFAULT_BOT_CONFIG.swingEngine,
    swingProfile: (SWING_PROFILE_IDS as readonly string[]).includes(row.swing_profile) ? row.swing_profile as SwingProfile : DEFAULT_BOT_CONFIG.swingProfile,
  };
}

type Db = pg.Pool;

async function loadConfig(d: Db, userId: string): Promise<TradingBotConfig> {
  const { rows } = await d.query('SELECT * FROM axi_trading_bot_configs WHERE user_id=$1', [userId]);
  return rows[0] ? shapeConfig(rows[0]) : { ...DEFAULT_BOT_CONFIG };
}

async function loadUserGates(d: Db, userId: string) {
  const { rows } = await d.query(
    'SELECT id,email,allow_trading,risk_status,balance,demo_balance FROM axi_users WHERE id=$1',
    [userId],
  );
  return rows[0] || null;
}

async function loadBotContext(d: Db, userId: string, config: TradingBotConfig) {
  const isDemo = config.mode === 'demo';
  const [open, today, last] = await Promise.all([
    d.query(
      `SELECT id,symbol,side,stop_loss FROM axi_trade_positions
        WHERE user_id=$1 AND status='OPEN' AND is_demo=$2 ORDER BY opened_at DESC LIMIT 50`,
      [userId, isDemo],
    ),
    d.query(
      `SELECT COUNT(*)::int AS n FROM axi_trading_bot_decisions
        WHERE user_id=$1 AND action='open' AND trade_id IS NOT NULL
          AND created_at >= date_trunc('day', NOW())`,
      [userId],
    ),
    d.query(
      `SELECT MAX(created_at) AS last_open FROM axi_trading_bot_decisions
        WHERE user_id=$1 AND action='open' AND trade_id IS NOT NULL`,
      [userId],
    ),
  ]);
  return {
    openPositions: open.rows.map((r: any) => ({ symbol: String(r.symbol), side: String(r.side) })),
    openPositionRows: open.rows.map((r: any) => ({
      id: String(r.id),
      symbol: String(r.symbol),
      side: String(r.side),
      stopLoss: r.stop_loss === null || r.stop_loss === undefined ? null : Number(r.stop_loss),
    })),
    botTradesToday: Number(today.rows[0]?.n || 0),
    lastBotOpenAt: last.rows[0]?.last_open ? new Date(last.rows[0].last_open) : null,
  };
}

/**
 * Risk-layer state for one evaluation: mode-matched balance, the bot's peak
 * balance (persisted when `persistPeak` so the drawdown guard survives
 * restarts), and today's realised PnL from closed bot trades in this mode.
 */
async function loadRiskState(
  d: Db,
  userId: string,
  config: TradingBotConfig,
  userRow: any,
  persistPeak: boolean,
): Promise<{ accountBalance: number | null; peakBalance: number | null; botDailyRealizedPnl: number | null }> {
  const isDemo = config.mode === 'demo';
  const accountBalance = userRow
    ? Number((isDemo ? userRow.demo_balance : userRow.balance) ?? 0)
    : null;
  const peakRes = await d.query('SELECT peak_balance FROM axi_trading_bot_configs WHERE user_id=$1', [userId]);
  let peakBalance = peakRes.rows[0]?.peak_balance === null || peakRes.rows[0]?.peak_balance === undefined
    ? null
    : Number(peakRes.rows[0].peak_balance);
  if (accountBalance !== null && Number.isFinite(accountBalance)) {
    const effective = Math.max(peakBalance ?? accountBalance, accountBalance);
    if (persistPeak && config.maxDrawdownPct > 0 && effective !== peakBalance) {
      await d.query('UPDATE axi_trading_bot_configs SET peak_balance=$2 WHERE user_id=$1', [userId, effective]);
    }
    peakBalance = effective;
  }
  const pnlRes = await d.query(
    `SELECT COALESCE(SUM(realized_pnl),0) AS pnl FROM axi_trade_positions
      WHERE user_id=$1 AND source='bot' AND is_demo=$2 AND status='CLOSED' AND closed_at >= date_trunc('day', NOW())`,
    [userId, isDemo],
  );
  return {
    accountBalance,
    peakBalance,
    botDailyRealizedPnl: Number(pnlRes.rows[0]?.pnl || 0),
  };
}

async function disableBot(d: Db, userId: string) {
  await d.query('UPDATE axi_trading_bot_configs SET enabled=FALSE, updated_at=NOW() WHERE user_id=$1', [userId]);
}

async function logDecision(
  d: Db,
  entry: { userId: string; symbol: string; action: string; side?: string | null; price?: number | null; reason: string; tradeId?: string | null; executionStatus?: number | null },
) {
  await d.query(
    `INSERT INTO axi_trading_bot_decisions(id,user_id,symbol,action,side,price,reason,trade_id,execution_status)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      'BOT-' + crypto.randomUUID().toUpperCase(),
      entry.userId,
      entry.symbol,
      entry.action,
      entry.side || null,
      entry.price ?? null,
      entry.reason.slice(0, 500),
      entry.tradeId || null,
      entry.executionStatus ?? null,
    ],
  );
}

function swingClientOrderId(userId: string, symbol: string, leg: BotPendingStopLeg): string {
  return `bot:swing:${userId}:${symbol}:${leg.side}:${leg.triggerPrice}`.slice(0, 64);
}

/** Cancel every worked swing-breakout pending order for this bot+symbol. */
async function cancelSwingBreakoutOrders(d: Db, userId: string, config: TradingBotConfig): Promise<number> {
  const result = await d.query(
    `UPDATE axi_trade_positions SET status='CANCELLED', closed_at=NOW(), closed_by='bot'
      WHERE user_id=$1 AND symbol=$2 AND source='bot' AND status='PENDING' AND is_demo=$3 AND client_order_id LIKE 'bot:swing:%'`,
    [userId, config.symbol, config.mode === 'demo'],
  );
  return Number(result.rowCount || 0);
}

/**
 * Reconcile the desired breakout bracket with the orders already working:
 * cancel stale legs whose trigger the structure has moved away from, then
 * place any missing legs as pending STOP orders. The cooldown gates only
 * NEW legs — while it is active the resting bracket is left untouched so a
 * refresh can never disarm the bot. Returns the decision to log (with the
 * placement outcome folded into the reason) plus the execution summary.
 */
async function placeSwingBracket(
  d: Db,
  getQuote: QuoteLookup,
  userId: string,
  userEmail: string,
  user: Awaited<ReturnType<typeof loadUserGates>>,
  config: TradingBotConfig,
  decision: Extract<BotDecision, { action: 'open' }>,
  context: Awaited<ReturnType<typeof loadBotContext>>,
  now: Date,
): Promise<{ execution: { status: number; body: any } | null; tradeId: string | null; decision: BotDecision }> {
  const isDemo = config.mode === 'demo';
  const legs = decision.pendingStops ?? [];
  const desired = legs.map((leg) => ({ leg, clientOrderId: swingClientOrderId(userId, config.symbol, leg) }));
  const existing = await d.query(
    `SELECT id, client_order_id FROM axi_trade_positions
      WHERE user_id=$1 AND symbol=$2 AND source='bot' AND status='PENDING' AND is_demo=$3 AND client_order_id LIKE 'bot:swing:%'`,
    [userId, config.symbol, isDemo],
  );
  const existingIds = new Set(existing.rows.map((row: any) => String(row.client_order_id)));
  const missing = desired.filter((entry) => !existingIds.has(entry.clientOrderId));

  if (missing.length && context.lastBotOpenAt && config.cooldownMinutes > 0) {
    const elapsedMinutes = (now.getTime() - context.lastBotOpenAt.getTime()) / 60000;
    if (elapsedMinutes < config.cooldownMinutes) {
      return {
        execution: null,
        tradeId: null,
        decision: {
          ...decision,
          reason: `${decision.reason} New breakout legs are deferred by the ${config.cooldownMinutes} minute cooldown; the resting bracket was left unchanged.`,
        },
      };
    }
  }

  const desiredIds = new Set(desired.map((entry) => entry.clientOrderId));
  const staleIds = existing.rows
    .filter((row: any) => !desiredIds.has(String(row.client_order_id)))
    .map((row: any) => String(row.id));
  if (staleIds.length) {
    await d.query(
      `UPDATE axi_trade_positions SET status='CANCELLED', closed_at=NOW(), closed_by='bot'
        WHERE id = ANY($1::text[]) AND user_id=$2 AND status='PENDING'`,
      [staleIds, userId],
    );
  }

  let execution: { status: number; body: any } | null = null;
  let tradeId: string | null = null;
  for (const { leg, clientOrderId } of missing) {
    execution = await placeTradeOrder(getQuote, {
      userId,
      userEmail: userEmail || String(user?.email || ''),
      userClaims: user ? { allow_trading: user.allow_trading, risk_status: user.risk_status } : {},
      demo: isDemo,
      symbol: config.symbol,
      side: leg.side,
      volume: leg.volume,
      leverage: config.leverage,
      stopLoss: leg.stopLoss,
      takeProfit: leg.takeProfit,
      orderType: 'STOP',
      stopPrice: leg.triggerPrice,
      source: 'bot',
      botStrategy: config.strategy,
      clientOrderId,
    });
    if (!tradeId) tradeId = execution.body?.position?.id || null;
  }

  const reason = missing.length
    ? `${decision.reason} Placed ${missing.length} breakout stop order(s); stale legs cancelled.`
    : `${decision.reason} Bracket already working at these levels; no new orders placed.`;
  return { execution, tradeId, decision: { ...decision, reason } };
}

/**
 * Run one bot evaluation for a customer: observe the price, evaluate the
 * signal with every risk cap, and — only on an "open" decision — place the
 * order through the shared trade-placement path. Every run is audit-logged.
 */
export interface BotSymbolResult {
  symbol: string;
  action: 'open' | 'skip';
  reason: string;
}

export async function runBotForUser(
  d: Db,
  getQuote: QuoteLookup,
  userId: string,
  userEmail: string,
): Promise<{ config: TradingBotConfig; decision: BotDecision; execution: { status: number; body: any } | null; trailedStops: number; results: BotSymbolResult[] }> {
  const config = await loadConfig(d, userId);
  const user = await loadUserGates(d, userId);
  const now = new Date();
  const symbols = botSymbolsOf(config);

  // Observe a fresh sample for every watched pair (the 2s feed does this
  // too; doing it here keeps manual "run one check" passes honest).
  for (const sym of symbols) {
    const q = getQuote(sym);
    if (q && Number.isFinite(Number(q.price)) && Number(q.price) > 0) {
      observePriceSample(sym, Number(q.price), now);
    }
  }

  // A stopped swing-breakout bot must not leave armed breakout orders
  // working in the account. Idempotent: a no-op once the bracket is clear.
  if (!config.enabled && config.strategy === 'swing_breakout') {
    for (const sym of symbols) {
      await cancelSwingBreakoutOrders(d, userId, { ...config, symbol: sym });
    }
  }

  // Trailing-stop pass: while the bot is running it may only TIGHTEN the stop
  // on its own open positions in the watched pairs. The trade engine still
  // enforces every stop server-side, so protection exists even if this bot
  // process stops (the exchange-side-stop equivalent).
  let trailedStops = 0;
  if (config.enabled && config.trailingStopPct > 0) {
    const trailContext = await loadBotContext(d, userId, config);
    for (const pos of trailContext.openPositionRows) {
      if (!symbols.includes(normalizeMarketSymbol(pos.symbol)) || pos.stopLoss === null) continue;
      const posQuote = getQuote(pos.symbol);
      const livePrice = Number(posQuote?.price);
      if (!posQuote || !Number.isFinite(livePrice) || livePrice <= 0 || (config.mode === 'live' && posQuote.stale)) continue;
      const next = trailedStopPrice(pos.side, pos.stopLoss, livePrice, config.trailingStopPct);
      if (next === null || next === pos.stopLoss) continue;
      const updated = await d.query(
        `UPDATE axi_trade_positions SET stop_loss=$3
          WHERE id=$1 AND user_id=$2 AND status='OPEN' AND source='bot' RETURNING id`,
        [pos.id, userId, next],
      );
      if (!updated.rows[0]) continue;
      trailedStops += 1;
      const actorEmail = String(user?.email || userEmail || '');
      await d.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'BOT_TRAILING_STOP',$2,$3,$4)`,
        [actorEmail, userId, actorEmail, JSON.stringify({ positionId: pos.id, symbol: pos.symbol, side: pos.side, from: pos.stopLoss, to: next, trailingStopPct: config.trailingStopPct })],
      );
      await logDecision(d, {
        userId,
        symbol: pos.symbol,
        action: 'trail',
        side: pos.side,
        price: livePrice,
        reason: `Trailing stop tightened on ${pos.side} ${pos.symbol}: ${pos.stopLoss} → ${next}.`,
        tradeId: pos.id,
      });
    }
  }

  const results: BotSymbolResult[] = [];
  let decision: BotDecision | null = null;
  let execution: { status: number; body: any } | null = null;

  // Evaluate each watched pair in turn. Context/risk are reloaded per pair
  // so caps (open positions, daily trades, cooldown) stay exact when an
  // earlier pair opens a trade in the same pass. A pair with no live price
  // simply skips — it never blocks the others.
  for (const sym of symbols) {
    const symConfig: TradingBotConfig = { ...config, symbol: sym };
    const quote = getQuote(sym);
    const context = await loadBotContext(d, userId, symConfig);
    const risk = await loadRiskState(d, userId, symConfig, user, true);
    let symDecision = evaluateBotDecision({
      config: symConfig,
      quote,
      samples: priceSamplesFor(sym),
      openPositions: context.openPositions,
      botTradesToday: context.botTradesToday,
      lastBotOpenAt: context.lastBotOpenAt,
      user,
      killSwitch: botKillSwitchActive(),
      now,
      accountBalance: risk.accountBalance,
      peakBalance: risk.peakBalance,
      botDailyRealizedPnl: risk.botDailyRealizedPnl,
      contractSize: contractSizeFor(sym),
    });

    // Drawdown kill switch: persist the stop so later pairs (and later
    // passes) cannot trade around it. The customer re-enables manually.
    if (symDecision.action === 'skip' && symDecision.disableBot) {
      await disableBot(d, userId);
    }
    if (symDecision.action === 'skip' && symDecision.cancelSwingBracket && config.strategy === 'swing_breakout') {
      await cancelSwingBreakoutOrders(d, userId, symConfig);
    }

    let symExecution: { status: number; body: any } | null = null;
    let tradeId: string | null = null;
    if (symDecision.action === 'open' && symDecision.pendingStops?.length) {
      const bracket = await placeSwingBracket(d, getQuote, userId, userEmail, user, symConfig, symDecision, context, now);
      symExecution = bracket.execution;
      tradeId = bracket.tradeId;
      symDecision = bracket.decision;
    } else if (symDecision.action === 'open') {
      symExecution = await placeTradeOrder(getQuote, {
        userId,
        userEmail: userEmail || String(user?.email || ''),
        userClaims: user ? { allow_trading: user.allow_trading, risk_status: user.risk_status } : {},
        demo: config.mode === 'demo',
        symbol: sym,
        side: symDecision.side,
        volume: symDecision.volume,
        leverage: config.leverage,
        stopLoss: symDecision.stopLoss,
        takeProfit: symDecision.takeProfit,
        orderType: 'MARKET',
        source: 'bot',
        botStrategy: config.strategy,
        // Window-keyed idempotency: a retried/overlapping run in the same
        // window returns the original position instead of doubling the trade.
        clientOrderId: botWindowClientOrderId(userId, sym, symDecision.side, now, config.cooldownMinutes),
      });
      tradeId = symExecution.body?.position?.id || null;
    }

    // Webhook-mode bots get entries only from signals; logging a "waiting"
    // skip every scheduler pass would bury the real decisions.
    if (config.strategy !== 'webhook') {
      await logDecision(d, {
        userId,
        symbol: sym,
        action: symDecision.action,
        side: symDecision.action === 'open' ? symDecision.side : null,
        price: symDecision.action === 'open' ? symDecision.price : (Number.isFinite(Number(quote?.price)) ? Number(quote?.price) : null),
        reason: symDecision.reason,
        tradeId,
        executionStatus: symExecution ? symExecution.status : null,
      });
    }

    results.push({ symbol: sym, action: symDecision.action, reason: symDecision.reason });

    // Headline decision for single-pair callers (page note): prefer the
    // first executed open, otherwise the primary pair's decision.
    if (decision === null || (decision.action !== 'open' && symDecision.action === 'open')) {
      decision = symDecision;
      execution = symExecution;
    }

    if (symDecision.action === 'skip' && symDecision.disableBot) break;
  }

  return {
    config,
    decision: decision ?? { action: 'skip', reason: 'No trading signal.' },
    execution,
    trailedStops,
    results,
  };
}

export async function initTradingBotControlPlane() {
  if (!db()) return false;
  await ensureSchema();
  return true;
}

// ---------------------------------------------------------------------------
// Routes + scheduler
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Webhook signals (TradingView-style alerts)
// ---------------------------------------------------------------------------

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (!a.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const webhookHits = new Map<string, { count: number; windowStart: number }>();

function hitWebhookRateLimit(key: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const entry = webhookHits.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    webhookHits.set(key, { count: 1, windowStart: now });
    return false;
  }
  entry.count += 1;
  if (webhookHits.size > 500) {
    for (const [k, v] of webhookHits) if (now - v.windowStart >= windowMs) webhookHits.delete(k);
  }
  return entry.count > 30;
}

/**
 * Process one webhook signal: { email, side: "BUY"|"SELL", symbol?, clientOrderId? }.
 * The signal passes through the exact same risk gates, caps and sizing as a
 * built-in strategy (`preSignalSkip` + `finalizeBotDecision`), then executes
 * via `placeTradeOrder`. A TradingView alert can therefore never bypass the
 * customer's own risk limits — it only ever *requests* an entry.
 */
async function runWebhookSignal(
  d: Db,
  getQuote: QuoteLookup,
  payload: Record<string, unknown>,
): Promise<{ status: number; body: any }> {
  const email = String(payload.email || '').trim().toLowerCase();
  if (!email) return { status: 400, body: { success: false, error: 'Webhook payload needs the account "email".' } };
  const sideRaw = String(payload.side || '').toUpperCase().trim();
  if (sideRaw !== 'BUY' && sideRaw !== 'SELL') {
    return { status: 400, body: { success: false, error: 'Webhook payload "side" must be "BUY" or "SELL".' } };
  }
  const side = sideRaw as 'BUY' | 'SELL';

  const { rows: userRows } = await d.query(
    'SELECT id,email,allow_trading,risk_status,balance,demo_balance FROM axi_users WHERE lower(email)=$1',
    [email],
  );
  const user = userRows[0];
  if (!user) return { status: 404, body: { success: false, error: 'No AxiTrades account found for that email.' } };
  const userId = String(user.id);

  const stored = await loadConfig(d, userId);
  if (!stored.enabled) {
    return { status: 409, body: { success: false, error: 'The bot is stopped for this account. No trade was placed.' } };
  }
  if (stored.strategy !== 'webhook') {
    return { status: 409, body: { success: false, error: "This account's bot strategy is not set to Webhook. No trade was placed." } };
  }

  let symbol = stored.symbol;
  if (payload.symbol !== undefined && String(payload.symbol).trim() !== '') {
    const normalized = normalizeMarketSymbol(String(payload.symbol).trim().slice(0, 24));
    if (!normalized) return { status: 400, body: { success: false, error: 'Webhook payload "symbol" is not a valid instrument.' } };
    symbol = normalized;
  }
  const config: TradingBotConfig = { ...stored, symbol };

  const quote = getQuote(symbol);
  const now = new Date();
  if (quote && Number.isFinite(Number(quote.price)) && Number(quote.price) > 0) {
    observePriceSample(symbol, Number(quote.price), now);
  }
  const context = await loadBotContext(d, userId, config);
  const risk = await loadRiskState(d, userId, config, user, true);
  const ctx: BotDecisionContext = {
    config,
    quote,
    samples: priceSamplesFor(symbol),
    openPositions: context.openPositions,
    botTradesToday: context.botTradesToday,
    lastBotOpenAt: context.lastBotOpenAt,
    user,
    killSwitch: botKillSwitchActive(),
    now,
    accountBalance: risk.accountBalance,
    peakBalance: risk.peakBalance,
    botDailyRealizedPnl: risk.botDailyRealizedPnl,
    contractSize: contractSizeFor(symbol),
  };

  let decision: BotDecision;
  const gate = preSignalSkip(ctx);
  if (gate) {
    decision = gate;
  } else {
    const price = Number(quote?.price);
    if (!quote || !Number.isFinite(price) || price <= 0) {
      decision = { action: 'skip', reason: `No live price is available for ${symbol}.` };
    } else if (config.mode === 'live' && quote.stale) {
      decision = { action: 'skip', reason: `The market feed for ${symbol} is stale.` };
    } else {
      decision = finalizeBotDecision(ctx, side, price, `Webhook signal: ${side} ${symbol} requested from an external alert.`);
    }
  }

  if (decision.action === 'skip' && decision.disableBot) {
    await disableBot(d, userId);
  }

  let execution: { status: number; body: any } | null = null;
  let tradeId: string | null = null;
  if (decision.action === 'open') {
    execution = await placeTradeOrder(getQuote, {
      userId,
      userEmail: String(user.email || ''),
      userClaims: { allow_trading: user.allow_trading, risk_status: user.risk_status },
      demo: config.mode === 'demo',
      symbol,
      side: decision.side,
      volume: decision.volume,
      leverage: config.leverage,
      stopLoss: decision.stopLoss,
      takeProfit: decision.takeProfit,
      orderType: 'MARKET',
      source: 'bot',
      botStrategy: 'webhook',
      clientOrderId: normalizeClientOrderId(payload.clientOrderId)
        || botWindowClientOrderId(userId, symbol, decision.side, now, config.cooldownMinutes),
    });
    tradeId = execution.body?.position?.id || null;
  }

  await logDecision(d, {
    userId,
    symbol,
    action: decision.action,
    side: decision.action === 'open' ? decision.side : null,
    price: decision.action === 'open' ? decision.price : (Number.isFinite(Number(quote?.price)) ? Number(quote?.price) : null),
    reason: decision.reason,
    tradeId,
    executionStatus: execution ? execution.status : null,
  });

  return {
    status: 200,
    body: {
      success: true,
      decision,
      execution: execution ? { status: execution.status, body: execution.body } : null,
    },
  };
}

export function registerTradingBotControlPlane(app: Express, getQuote: QuoteLookup) {
  app.get('/api/bot/config', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading bot is unavailable right now. No bot trades were placed.' });
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      await ensureSchema();
      const config = await loadConfig(d, userId);
      const user = await loadUserGates(d, userId);
      const context = await loadBotContext(d, userId, config);
      const risk = await loadRiskState(d, userId, config, user, false);
      const { rows: decisions } = await d.query(
        `SELECT id,symbol,action,side,price,reason,trade_id,execution_status,created_at
           FROM axi_trading_bot_decisions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20`,
        [userId],
      );
      const liveExecutionEnabled = botLiveExecutionEnabled();
      const liveBlocked = !liveExecutionEnabled || Boolean(user && (user.allow_trading === false || String(user.risk_status || '').toUpperCase() === 'RESTRICTED'));
      const liveQuote = getQuote(config.symbol);
      const liveQuotePrice = Number(liveQuote?.price);
      return res.set('Cache-Control', 'no-store').json({
        success: true,
        config,
        status: {
          enabled: config.enabled,
          killSwitchActive: botKillSwitchActive(),
          liveBlocked,
          liveExecutionEnabled,
          accountFound: Boolean(user),
          openPositions: context.openPositions,
          openPositionCount: context.openPositions.length,
          botTradesToday: context.botTradesToday,
          lastBotOpenAt: context.lastBotOpenAt,
          accountBalance: risk.accountBalance,
          peakBalance: risk.peakBalance,
          botDailyRealizedPnl: risk.botDailyRealizedPnl,
          // Heartbeat for the session bar: newest logged decision (every
          // scheduler/manual pass writes one, webhook waits excepted) plus
          // the scheduler cadence and the configured symbol's feed state.
          lastEvaluatedAt: decisions[0]?.created_at ?? null,
          pollSeconds: botPollSeconds(),
          feedPrice: Number.isFinite(liveQuotePrice) && liveQuotePrice > 0 ? liveQuotePrice : null,
          feedStale: Boolean(liveQuote?.stale),
        },
        decisions: decisions.map((r: any) => ({
          id: r.id,
          symbol: r.symbol,
          action: r.action,
          side: r.side,
          price: r.price === null ? null : Number(r.price),
          reason: r.reason,
          tradeId: r.trade_id,
          executionStatus: r.execution_status,
          createdAt: r.created_at,
        })),
      });
    } catch (error: any) {
      console.error('[Axi bot] config load failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Trading bot settings could not be loaded.' });
    }
  });

  app.post('/api/bot/config', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading bot is unavailable right now. No bot trades were placed.' });
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      await ensureSchema();
      const existing = await loadConfig(d, userId);
      const validation = validateBotConfig((req.body || {}) as Record<string, unknown>, existing);
      if (validation.ok === false) return res.status(400).json({ success: false, error: validation.error });
      const config = validation.config;

      if (config.enabled && config.mode === 'live' && !botLiveExecutionEnabled()) {
        return res.status(403).json({ success: false, error: 'Live bot execution is disabled by the administrator. Demo mode remains available.' });
      }

      if (config.enabled && config.mode === 'live') {
        const user = await loadUserGates(d, userId);
        if (!user) return res.status(404).json({ success: false, error: 'Account not found.' });
        if (user.allow_trading === false || String(user.risk_status || '').toUpperCase() === 'RESTRICTED') {
          return res.status(403).json({ success: false, error: 'Live bot trading is not enabled for this account. Demo mode remains available.' });
        }
      }

      await d.query(
        `INSERT INTO axi_trading_bot_configs(
           user_id,user_email,enabled,mode,strategy,symbol,volume,leverage,
           move_threshold_pct,stop_loss_pct,take_profit_pct,max_open_positions,max_trades_per_day,cooldown_minutes,
           risk_per_trade_pct,max_daily_loss_pct,max_drawdown_pct,trailing_stop_pct,swing_engine,swing_profile,symbols,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,NOW())
         ON CONFLICT(user_id) DO UPDATE SET
           user_email=EXCLUDED.user_email,enabled=EXCLUDED.enabled,mode=EXCLUDED.mode,strategy=EXCLUDED.strategy,
           symbol=EXCLUDED.symbol,volume=EXCLUDED.volume,leverage=EXCLUDED.leverage,
           move_threshold_pct=EXCLUDED.move_threshold_pct,stop_loss_pct=EXCLUDED.stop_loss_pct,
           take_profit_pct=EXCLUDED.take_profit_pct,max_open_positions=EXCLUDED.max_open_positions,
           max_trades_per_day=EXCLUDED.max_trades_per_day,cooldown_minutes=EXCLUDED.cooldown_minutes,
           risk_per_trade_pct=EXCLUDED.risk_per_trade_pct,max_daily_loss_pct=EXCLUDED.max_daily_loss_pct,
           max_drawdown_pct=EXCLUDED.max_drawdown_pct,trailing_stop_pct=EXCLUDED.trailing_stop_pct,
           swing_engine=EXCLUDED.swing_engine,swing_profile=EXCLUDED.swing_profile,symbols=EXCLUDED.symbols,updated_at=NOW()`,
        [
          userId, String(req.user?.email || ''),
          config.enabled, config.mode, config.strategy, config.symbol, config.volume, config.leverage,
          config.moveThresholdPct, config.stopLossPct, config.takeProfitPct,
          config.maxOpenPositions, config.maxTradesPerDay, config.cooldownMinutes,
          config.riskPerTradePct, config.maxDailyLossPct, config.maxDrawdownPct, config.trailingStopPct,
          config.swingEngine, config.swingProfile, config.symbols.join(','),
        ],
      );
      if (shouldResetBotPeak(existing, config)) {
        await d.query('UPDATE axi_trading_bot_configs SET peak_balance=NULL WHERE user_id=$1', [userId]);
      }
      return res.json({ success: true, config });
    } catch (error: any) {
      console.error('[Axi bot] config save failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Trading bot settings could not be saved.' });
    }
  });

  app.post('/api/bot/run', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading bot is unavailable right now. No bot trades were placed.' });
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      await ensureSchema();
      const result = await runBotForUser(d, getQuote, userId, String(req.user?.email || ''));
      return res.json({
        success: true,
        decision: result.decision,
        execution: result.execution ? { status: result.execution.status, body: result.execution.body } : null,
        results: result.results,
        config: result.config,
      });
    } catch (error: any) {
      console.error('[Axi bot] run failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Bot check failed. No trade was placed by this check.' });
    }
  });

  // External alert intake (TradingView-style webhooks). Secret-protected with
  // TRADING_BOT_WEBHOOK_SECRET (Authorization: Bearer <secret> or
  // x-bot-secret header); disabled entirely when the secret is unset. Signals
  // still pass every risk gate/cap in runWebhookSignal before any order.
  app.post('/api/bot/webhook', async (req: any, res) => {
    const secret = String(process.env.TRADING_BOT_WEBHOOK_SECRET || '');
    if (!secret) return res.status(503).json({ success: false, error: 'Bot webhooks are not configured on this server.' });
    const authorization = String(req.headers?.authorization || '');
    const provided = authorization.startsWith('Bearer ')
      ? authorization.slice(7).trim()
      : String(req.headers?.['x-bot-secret'] || '');
    if (!secretsMatch(provided, secret)) return res.status(401).json({ success: false, error: 'Invalid webhook secret.' });
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (hitWebhookRateLimit(ip)) return res.status(429).json({ success: false, error: 'Too many webhook signals. Try again shortly.' });
    if (botKillSwitchActive()) return res.status(403).json({ success: false, error: 'Trading bot execution is disabled by the administrator kill switch.' });
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Trading bot is unavailable right now. No bot trades were placed.' });
    try {
      await ensureSchema();
      const result = await runWebhookSignal(d, getQuote, (req.body || {}) as Record<string, unknown>);
      return res.status(result.status).json(result.body);
    } catch (error: any) {
      console.error('[Axi bot] webhook signal failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Webhook signal could not be processed. No trade was placed by this signal.' });
    }
  });

  // Scheduler: evaluates every enabled bot on the server clock so automated
  // trading continues with no browser open. Unref'd like the trade engine.
  if (db()) {
    const pollSeconds = botPollSeconds();
    let running = false;
    const timer = setInterval(async () => {
      if (running || botKillSwitchActive()) return;
      running = true;
      try {
        const d = db();
        if (!d) return;
        await ensureSchema();
        const { rows } = await d.query(
          `SELECT user_id,user_email FROM axi_trading_bot_configs WHERE enabled=TRUE ORDER BY updated_at ASC LIMIT 100`,
        );
        for (const row of rows) {
          try {
            await runBotForUser(d, getQuote, String(row.user_id), String(row.user_email || ''));
          } catch (error: any) {
            console.error(`[Axi bot] scheduled run failed for user ${row.user_id}:`, error?.message || error);
          }
        }
      } catch (error: any) {
        console.error('[Axi bot] scheduled poll failed:', error?.message || error);
      } finally {
        running = false;
      }
    }, pollSeconds * 1000);
    if (typeof (timer as any).unref === 'function') (timer as any).unref();
  }
}
