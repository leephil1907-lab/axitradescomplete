import type { Express } from 'express';
import crypto from 'node:crypto';
import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import { requireAuth } from './adminAuth';
import { ALLOWED_LEVERAGE, placeTradeOrder, type QuoteLookup } from './tradeControlPlane';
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

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export type BotStrategy = 'momentum' | 'mean_reversion';
export type BotMode = 'demo' | 'live';

export interface TradingBotConfig {
  enabled: boolean;
  mode: BotMode;
  strategy: BotStrategy;
  symbol: string;
  volume: number;
  leverage: number;
  /** Signal threshold, percent away from the reference price. */
  moveThresholdPct: number;
  stopLossPct: number;
  takeProfitPct: number;
  maxOpenPositions: number;
  maxTradesPerDay: number;
  cooldownMinutes: number;
}

export const DEFAULT_BOT_CONFIG: TradingBotConfig = {
  enabled: false,
  mode: 'demo',
  strategy: 'momentum',
  symbol: 'EURUSD',
  volume: 0.01,
  leverage: 100,
  moveThresholdPct: 0.15,
  stopLossPct: 0.5,
  takeProfitPct: 1,
  maxOpenPositions: 1,
  maxTradesPerDay: 10,
  cooldownMinutes: 15,
};

/** Hard ceiling for bot volume, far below the terminal's manual maximum. */
export const BOT_MAX_VOLUME = 1;

const BOT_STRATEGIES: readonly BotStrategy[] = ['momentum', 'mean_reversion'];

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
    return { ok: false, error: 'Bot strategy must be "momentum" or "mean_reversion".' };
  }

  const symbol = normalizeMarketSymbol(String(merged.symbol || '').trim().slice(0, 24));
  if (!symbol) return { ok: false, error: 'Select a valid instrument for the bot.' };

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

  return {
    ok: true,
    config: {
      enabled: merged.enabled === true,
      mode: mode as BotMode,
      strategy: strategy as BotStrategy,
      symbol,
      volume,
      leverage,
      moveThresholdPct,
      stopLossPct,
      takeProfitPct,
      maxOpenPositions,
      maxTradesPerDay,
      cooldownMinutes,
    },
  };
}

// ---------------------------------------------------------------------------
// Price samples + signal evaluation (pure, unit-testable)
// ---------------------------------------------------------------------------

export interface PriceSample { ts: number; price: number }

const SAMPLE_WINDOW_MS = 15 * 60 * 1000;
const MAX_SAMPLES_PER_SYMBOL = 240;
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

export type BotDecision =
  | { action: 'skip'; reason: string }
  | { action: 'open'; side: 'BUY' | 'SELL'; price: number; stopLoss: number; takeProfit: number; reason: string };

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
}

function roundPrice(value: number): number {
  return Number(value.toPrecision(8));
}

export function evaluateBotDecision(ctx: BotDecisionContext): BotDecision {
  const { config, now } = ctx;
  const skip = (reason: string): BotDecision => ({ action: 'skip', reason });

  if (ctx.killSwitch) return skip('Trading bot execution is disabled by the administrator kill switch.');
  if (!config.enabled) return skip('Bot is stopped. Enable it to start automated trading.');

  if (config.mode === 'live') {
    if (!ctx.user) return skip('Account not found.');
    if (ctx.user.allow_trading === false || String(ctx.user.risk_status || '').toUpperCase() === 'RESTRICTED') {
      return skip('Live bot trading is not enabled for this account.');
    }
  }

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
  } else {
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
  }

  if (!side) return skip('No trading signal.');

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

  const stopLoss = roundPrice(side === 'BUY' ? price * (1 - config.stopLossPct / 100) : price * (1 + config.stopLossPct / 100));
  const takeProfit = roundPrice(side === 'BUY' ? price * (1 + config.takeProfitPct / 100) : price * (1 - config.takeProfitPct / 100));
  return { action: 'open', side, price, stopLoss, takeProfit, reason };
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
        volume NUMERIC(18,8) NOT NULL DEFAULT 0.01,
        leverage INTEGER NOT NULL DEFAULT 100,
        move_threshold_pct NUMERIC(18,8) NOT NULL DEFAULT 0.15,
        stop_loss_pct NUMERIC(18,8) NOT NULL DEFAULT 0.5,
        take_profit_pct NUMERIC(18,8) NOT NULL DEFAULT 1,
        max_open_positions INTEGER NOT NULL DEFAULT 1,
        max_trades_per_day INTEGER NOT NULL DEFAULT 10,
        cooldown_minutes INTEGER NOT NULL DEFAULT 15,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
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
  return {
    enabled: Boolean(row.enabled),
    mode: row.mode === 'live' ? 'live' : 'demo',
    strategy: row.strategy === 'mean_reversion' ? 'mean_reversion' : 'momentum',
    symbol: String(row.symbol || DEFAULT_BOT_CONFIG.symbol),
    volume: Number(row.volume || DEFAULT_BOT_CONFIG.volume),
    leverage: Number(row.leverage || DEFAULT_BOT_CONFIG.leverage),
    moveThresholdPct: Number(row.move_threshold_pct ?? DEFAULT_BOT_CONFIG.moveThresholdPct),
    stopLossPct: Number(row.stop_loss_pct ?? DEFAULT_BOT_CONFIG.stopLossPct),
    takeProfitPct: Number(row.take_profit_pct ?? DEFAULT_BOT_CONFIG.takeProfitPct),
    maxOpenPositions: Number(row.max_open_positions || DEFAULT_BOT_CONFIG.maxOpenPositions),
    maxTradesPerDay: Number(row.max_trades_per_day || DEFAULT_BOT_CONFIG.maxTradesPerDay),
    cooldownMinutes: Number(row.cooldown_minutes ?? DEFAULT_BOT_CONFIG.cooldownMinutes),
  };
}

type Db = pg.Pool;

async function loadConfig(d: Db, userId: string): Promise<TradingBotConfig> {
  const { rows } = await d.query('SELECT * FROM axi_trading_bot_configs WHERE user_id=$1', [userId]);
  return rows[0] ? shapeConfig(rows[0]) : { ...DEFAULT_BOT_CONFIG };
}

async function loadUserGates(d: Db, userId: string) {
  const { rows } = await d.query(
    'SELECT id,email,allow_trading,risk_status FROM axi_users WHERE id=$1',
    [userId],
  );
  return rows[0] || null;
}

async function loadBotContext(d: Db, userId: string, config: TradingBotConfig) {
  const isDemo = config.mode === 'demo';
  const [open, today, last] = await Promise.all([
    d.query(
      `SELECT symbol,side FROM axi_trade_positions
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
    botTradesToday: Number(today.rows[0]?.n || 0),
    lastBotOpenAt: last.rows[0]?.last_open ? new Date(last.rows[0].last_open) : null,
  };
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

/**
 * Run one bot evaluation for a customer: observe the price, evaluate the
 * signal with every risk cap, and — only on an "open" decision — place the
 * order through the shared trade-placement path. Every run is audit-logged.
 */
export async function runBotForUser(
  d: Db,
  getQuote: QuoteLookup,
  userId: string,
  userEmail: string,
): Promise<{ config: TradingBotConfig; decision: BotDecision; execution: { status: number; body: any } | null }> {
  const config = await loadConfig(d, userId);
  const user = await loadUserGates(d, userId);
  const quote = getQuote(config.symbol);
  const now = new Date();
  if (quote && Number.isFinite(Number(quote.price)) && Number(quote.price) > 0) {
    observePriceSample(config.symbol, Number(quote.price), now);
  }
  const context = await loadBotContext(d, userId, config);
  const decision = evaluateBotDecision({
    config,
    quote,
    samples: priceSamplesFor(config.symbol),
    openPositions: context.openPositions,
    botTradesToday: context.botTradesToday,
    lastBotOpenAt: context.lastBotOpenAt,
    user,
    killSwitch: botKillSwitchActive(),
    now,
  });

  let execution: { status: number; body: any } | null = null;
  let tradeId: string | null = null;
  if (decision.action === 'open') {
    execution = await placeTradeOrder(getQuote, {
      userId,
      userEmail: userEmail || String(user?.email || ''),
      userClaims: user ? { allow_trading: user.allow_trading, risk_status: user.risk_status } : {},
      demo: config.mode === 'demo',
      symbol: config.symbol,
      side: decision.side,
      volume: config.volume,
      leverage: config.leverage,
      stopLoss: decision.stopLoss,
      takeProfit: decision.takeProfit,
      orderType: 'MARKET',
      source: 'bot',
      botStrategy: config.strategy,
    });
    tradeId = execution.body?.position?.id || null;
  }

  await logDecision(d, {
    userId,
    symbol: config.symbol,
    action: decision.action,
    side: decision.action === 'open' ? decision.side : null,
    price: decision.action === 'open' ? decision.price : (Number.isFinite(Number(quote?.price)) ? Number(quote?.price) : null),
    reason: decision.reason,
    tradeId,
    executionStatus: execution ? execution.status : null,
  });

  return { config, decision, execution };
}

export async function initTradingBotControlPlane() {
  if (!db()) return false;
  await ensureSchema();
  return true;
}

// ---------------------------------------------------------------------------
// Routes + scheduler
// ---------------------------------------------------------------------------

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
      const { rows: decisions } = await d.query(
        `SELECT id,symbol,action,side,price,reason,trade_id,execution_status,created_at
           FROM axi_trading_bot_decisions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20`,
        [userId],
      );
      const liveBlocked = Boolean(user && (user.allow_trading === false || String(user.risk_status || '').toUpperCase() === 'RESTRICTED'));
      return res.set('Cache-Control', 'no-store').json({
        success: true,
        config,
        status: {
          enabled: config.enabled,
          killSwitchActive: botKillSwitchActive(),
          liveBlocked,
          accountFound: Boolean(user),
          openPositions: context.openPositions,
          openPositionCount: context.openPositions.length,
          botTradesToday: context.botTradesToday,
          lastBotOpenAt: context.lastBotOpenAt,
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
           move_threshold_pct,stop_loss_pct,take_profit_pct,max_open_positions,max_trades_per_day,cooldown_minutes,updated_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
         ON CONFLICT(user_id) DO UPDATE SET
           user_email=EXCLUDED.user_email,enabled=EXCLUDED.enabled,mode=EXCLUDED.mode,strategy=EXCLUDED.strategy,
           symbol=EXCLUDED.symbol,volume=EXCLUDED.volume,leverage=EXCLUDED.leverage,
           move_threshold_pct=EXCLUDED.move_threshold_pct,stop_loss_pct=EXCLUDED.stop_loss_pct,
           take_profit_pct=EXCLUDED.take_profit_pct,max_open_positions=EXCLUDED.max_open_positions,
           max_trades_per_day=EXCLUDED.max_trades_per_day,cooldown_minutes=EXCLUDED.cooldown_minutes,updated_at=NOW()`,
        [
          userId, String(req.user?.email || ''),
          config.enabled, config.mode, config.strategy, config.symbol, config.volume, config.leverage,
          config.moveThresholdPct, config.stopLossPct, config.takeProfitPct,
          config.maxOpenPositions, config.maxTradesPerDay, config.cooldownMinutes,
        ],
      );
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
        config: result.config,
      });
    } catch (error: any) {
      console.error('[Axi bot] run failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Bot check failed. No trade was placed by this check.' });
    }
  });

  // Scheduler: evaluates every enabled bot on the server clock so automated
  // trading continues with no browser open. Unref'd like the trade engine.
  if (db()) {
    const pollSeconds = Math.min(600, Math.max(15, Number(process.env.TRADING_BOT_POLL_SECONDS || 60) || 60));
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
