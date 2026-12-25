import type { Express } from 'express';
import crypto from 'node:crypto';
import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import { requireAdmin, requireAuth } from './adminAuth';
import { normalizeMarketSymbol } from '../src/data/marketSymbols';
import {
  isMetaApiConfigured,
  MetaApiError,
  MetaApiNotConfigured,
  resolveAiTraderProvider,
  summarizeMetaApiAccount,
  type AiTraderProvider,
} from './aiTrader/metaApiProvider';
import {
  generateStrategySignals,
  reconcileSignals,
  type RawSignal,
  type ReconciledSignal,
  type StrategyConfigLite,
} from './aiTrader/signalEngine';
import {
  defaultAiTraderSampleStore,
  type AiTraderSampleStore,
} from './aiTrader/sampleStore';
import { evaluateRiskGate, drawdownPctFromPeak, type RiskEvaluation } from './aiTrader/riskEngine';
import { runBacktest, type BacktestResult } from './aiTrader/backtest';
import { CANONICAL_INSTRUMENTS } from '../src/data';

/**
 * Axi AI Trader control plane (Stage 1–2 of docs/AI-TRADER.md).
 *
 * Model, per the implementation plan:
 *  - Administrators manage strategies, risk limits and suspension — they can
 *    NEVER authorize automated trading on a customer's account. Only the
 *    customer linking their own MT4/MT5 account (or explicitly authorizing)
 *    creates an `ai_bot_permissions` grant.
 *  - MT credentials are encrypted at rest (AES-256-GCM), never returned by
 *    any API, and only ever sent to MetaApi over TLS.
 *  - Execution is fail-closed at every layer: provider token, encryption
 *    key, customer permission, account connection, admin suspension,
 *    strategy enablement, risk caps and the `AI_TRADER_EXECUTION_ENABLED`
 *    env gate must ALL pass (see `evaluateExecutionGate`).
 *  - Every order carries a unique `execution_id`; retries return the
 *    existing record instead of placing a second order.
 */

type Db = pg.Pool;

let pool: Db | null = null;
function defaultPool(): Db | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: postgresSsl(),
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }
  return pool;
}

// ---------------------------------------------------------------------------
// Credential encryption (AES-256-GCM, fail-closed without a key)
// ---------------------------------------------------------------------------

/** 32-byte key from `AI_TRADER_ENCRYPTION_KEY` (64 hex chars or base64). */
export function encryptionKeyFromEnv(env: NodeJS.ProcessEnv = process.env): Buffer | null {
  const raw = String(env.AI_TRADER_ENCRYPTION_KEY || '').trim();
  if (!raw) return null;
  try {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
    const decoded = Buffer.from(raw, 'base64');
    return decoded.length === 32 ? decoded : null;
  } catch {
    return null;
  }
}

export function encryptSecretWithKey(plain: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
}

export function decryptSecretWithKey(blob: string, key: Buffer): string {
  const [version, ivB64, tagB64, ctB64] = String(blob || '').split(':');
  if (version !== 'v1' || !ivB64 || !tagB64 || !ctB64) throw new Error('Malformed encrypted credential.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString('utf8');
}

export function maskLogin(login: string): string {
  const digits = String(login || '');
  return digits.length > 4 ? `••••${digits.slice(-4)}` : '••••';
}

/** Deterministic MetaApi magic per customer+platform (identifies our trades). */
export function aiMagicFor(userId: string, platform: string): number {
  const hash = crypto.createHash('sha256').update(`${userId}:${platform}`).digest('hex');
  return (parseInt(hash.slice(0, 8), 16) % 900000) + 100000;
}

// ---------------------------------------------------------------------------
// Risk profiles — plan defaults + administrator-proof hard caps
// ---------------------------------------------------------------------------

export interface AiTraderRiskProfile {
  riskPerTradePct: number;
  maxDailyLossPct: number;
  maxDrawdownPct: number;
  maxOpenPositions: number;
}

/** Plan starting limits (demo phase). */
export const AI_TRADER_DEFAULT_RISK: AiTraderRiskProfile = {
  riskPerTradePct: 0.5,
  maxDailyLossPct: 2,
  maxDrawdownPct: 5,
  maxOpenPositions: 3,
};

/** Hard safety caps: even an administrator cannot set limits beyond these. */
export const AI_TRADER_HARD_LIMITS = {
  riskPerTradePct: 2,
  maxDailyLossPct: 5,
  maxDrawdownPct: 10,
  maxOpenPositions: 5,
} as const;

export function validateRiskProfile(
  raw: Record<string, unknown>,
  base: AiTraderRiskProfile = AI_TRADER_DEFAULT_RISK,
): { ok: true; profile: AiTraderRiskProfile } | { ok: false; error: string } {
  const num = (value: unknown, fallback: number, cap: number, label: string) => {
    if (value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0 || n > cap) {
      throw new Error(`${label} must be between 0 and ${cap} (hard safety cap).`);
    }
    return n;
  };
  try {
    const maxOpenPositionsRaw = raw.maxOpenPositions;
    const maxOpenPositions = maxOpenPositionsRaw === undefined ? base.maxOpenPositions : Number(maxOpenPositionsRaw);
    if (!Number.isInteger(maxOpenPositions) || maxOpenPositions < 0 || maxOpenPositions > AI_TRADER_HARD_LIMITS.maxOpenPositions) {
      return { ok: false, error: `Maximum simultaneous positions must be a whole number between 0 and ${AI_TRADER_HARD_LIMITS.maxOpenPositions} (hard safety cap).` };
    }
    return {
      ok: true,
      profile: {
        riskPerTradePct: num(raw.riskPerTradePct, base.riskPerTradePct, AI_TRADER_HARD_LIMITS.riskPerTradePct, 'Risk per trade'),
        maxDailyLossPct: num(raw.maxDailyLossPct, base.maxDailyLossPct, AI_TRADER_HARD_LIMITS.maxDailyLossPct, 'Maximum daily loss'),
        maxDrawdownPct: num(raw.maxDrawdownPct, base.maxDrawdownPct, AI_TRADER_HARD_LIMITS.maxDrawdownPct, 'Maximum account drawdown'),
        maxOpenPositions,
      },
    };
  } catch (error: any) {
    return { ok: false, error: String(error?.message || 'Invalid risk profile.') };
  }
}

/** Clamp any stored profile into the hard caps (defence in depth on read). */
export function clampRiskProfile(profile: AiTraderRiskProfile): AiTraderRiskProfile {
  return {
    riskPerTradePct: Math.min(Math.max(0, profile.riskPerTradePct || 0), AI_TRADER_HARD_LIMITS.riskPerTradePct),
    maxDailyLossPct: Math.min(Math.max(0, profile.maxDailyLossPct || 0), AI_TRADER_HARD_LIMITS.maxDailyLossPct),
    maxDrawdownPct: Math.min(Math.max(0, profile.maxDrawdownPct || 0), AI_TRADER_HARD_LIMITS.maxDrawdownPct),
    maxOpenPositions: Math.min(
      Math.max(0, Math.floor(profile.maxOpenPositions || 0)),
      AI_TRADER_HARD_LIMITS.maxOpenPositions,
    ),
  };
}

// ---------------------------------------------------------------------------
// Execution gate (pure) — every layer must pass
// ---------------------------------------------------------------------------

export interface ExecutionGateInput {
  providerConfigured: boolean;
  executionEnabled: boolean;
  killSwitchActive: boolean;
  permissionAuthorized: boolean;
  accountStatus: string;
  accountType: 'demo' | 'live';
  demoOnly: boolean;
  strategyEnabled?: boolean;
}

export function evaluateExecutionGate(input: ExecutionGateInput): { allowed: boolean; blockedBy: string[] } {
  const blockedBy: string[] = [];
  if (!input.providerConfigured) blockedBy.push('provider_not_configured');
  if (!input.executionEnabled) blockedBy.push('execution_disabled');
  if (input.killSwitchActive) blockedBy.push('kill_switch');
  if (!input.permissionAuthorized) blockedBy.push('not_authorized');
  if (input.accountStatus === 'suspended') blockedBy.push('account_suspended');
  else if (input.accountStatus !== 'connected') blockedBy.push('account_not_connected');
  if (input.demoOnly && input.accountType !== 'demo') blockedBy.push('live_account_blocked_by_demo_only');
  if (input.strategyEnabled === false) blockedBy.push('strategy_disabled');
  return { allowed: blockedBy.length === 0, blockedBy };
}

export function aiTraderKillSwitchActive(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AI_TRADER_KILL_SWITCH === 'true';
}

export function aiTraderExecutionEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AI_TRADER_EXECUTION_ENABLED === 'true' && !aiTraderKillSwitchActive(env);
}

/**
 * Live MT4/MT5 execution has an independent release gate. Enabling the
 * strategy scheduler or demo execution must never silently authorize live
 * accounts. This flag is intentionally false in Render until broker,
 * account-type detection, and production execution checks are completed.
 */
export function aiTraderLiveExecutionEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AI_TRADER_LIVE_EXECUTION_ENABLED === 'true' && !aiTraderKillSwitchActive(env);
}

// ---------------------------------------------------------------------------
// Linking input validation
// ---------------------------------------------------------------------------

export interface AiTraderLinkInput {
  platform: 'MT4' | 'MT5';
  server: string;
  login: string;
  password: string;
  accountType: 'demo' | 'live';
}

export function validateLinkInput(raw: Record<string, unknown>): { ok: true; value: AiTraderLinkInput } | { ok: false; error: string } {
  const platform = String(raw.platform || '').trim().toUpperCase();
  if (platform !== 'MT4' && platform !== 'MT5') return { ok: false, error: 'Select MT4 or MT5.' };
  const server = String(raw.server || '').trim().slice(0, 80);
  if (!server) return { ok: false, error: 'Enter the exact broker server name (as shown in your MT app).' };
  const login = String(raw.login || '').trim();
  if (!/^\d{4,20}$/.test(login)) return { ok: false, error: 'Trading account number must be 4–20 digits.' };
  const password = String(raw.password || '');
  if (!password || password.length > 256) return { ok: false, error: 'Enter the MT trading password.' };
  const accountTypeRaw = String(raw.accountType || 'demo').trim().toLowerCase();
  if (accountTypeRaw !== 'demo' && accountTypeRaw !== 'live') return { ok: false, error: 'Account type must be "demo" or "live".' };
  return { ok: true, value: { platform, server, login, password, accountType: accountTypeRaw } };
}

// ---------------------------------------------------------------------------
// Strategy seeds (Stage 3 signal engines will consume these parameters)
// ---------------------------------------------------------------------------

export const AI_TRADER_STRATEGY_SEEDS: Array<{ key: string; title: string; params: Record<string, unknown> }> = [
  {
    key: 'trend_following',
    title: 'Trend Following',
    params: {
      emaFast: 20, emaMid: 50, emaSlow: 200,
      macd: { fast: 12, slow: 26, signal: 9 },
      requireMultiTimeframe: true,
      stopLossMethod: 'atr', atrPeriod: 14, atrMultiplier: 2,
    },
  },
  {
    key: 'breakout',
    title: 'Breakout Trading',
    params: {
      lookbackBars: 20, confirmBars: 1,
      tickActivityWindowMinutes: 15,
      falseBreakoutFilterPct: 0.1,
    },
  },
  {
    key: 'reversal',
    title: 'Reversal Detection',
    params: {
      rsiPeriod: 14, divergenceLookback: 14,
      requireMomentumConfirmation: true,
      volatilityFilter: { atrPeriod: 14, minAtrPct: 0.05 },
    },
  },
];

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

let schemaReady: Promise<void> | null = null;

async function ensureSchema(d: Db): Promise<void> {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const schemaSql = `
      CREATE TABLE IF NOT EXISTS ai_bot_accounts(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_email TEXT NOT NULL DEFAULT '',
        platform TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT 'metaapi',
        external_account_id TEXT,
        pending_transaction_id TEXT,
        server_name TEXT NOT NULL DEFAULT '',
        login TEXT NOT NULL DEFAULT '',
        login_last4 TEXT NOT NULL DEFAULT '',
        credentials_encrypted TEXT NOT NULL DEFAULT '',
        account_type TEXT NOT NULL DEFAULT 'demo',
        status TEXT NOT NULL DEFAULT 'pending',
        connection_status TEXT,
        magic INTEGER,
        last_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS ai_bot_accounts_user_idx ON ai_bot_accounts(user_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS ai_bot_permissions(
        user_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        authorized BOOLEAN NOT NULL DEFAULT FALSE,
        authorized_at TIMESTAMPTZ,
        revoked_at TIMESTAMPTZ,
        source TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY(user_id, platform)
      );
      CREATE TABLE IF NOT EXISTS ai_bot_strategies(
        id TEXT PRIMARY KEY,
        strategy_key TEXT NOT NULL,
        version INTEGER NOT NULL,
        title TEXT NOT NULL DEFAULT '',
        params JSONB NOT NULL DEFAULT '{}'::jsonb,
        enabled BOOLEAN NOT NULL DEFAULT FALSE,
        is_active BOOLEAN NOT NULL DEFAULT FALSE,
        published_by TEXT NOT NULL DEFAULT '',
        published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(strategy_key, version)
      );
      CREATE TABLE IF NOT EXISTS ai_bot_risk_profiles(
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL,
        user_id TEXT,
        risk_per_trade_pct NUMERIC(18,8) NOT NULL DEFAULT 0.5,
        max_daily_loss_pct NUMERIC(18,8) NOT NULL DEFAULT 2,
        max_drawdown_pct NUMERIC(18,8) NOT NULL DEFAULT 5,
        max_open_positions INTEGER NOT NULL DEFAULT 3,
        updated_by TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS ai_bot_risk_global_uidx ON ai_bot_risk_profiles(scope) WHERE scope = 'global';
      CREATE UNIQUE INDEX IF NOT EXISTS ai_bot_risk_user_uidx ON ai_bot_risk_profiles(user_id) WHERE scope = 'user';
      CREATE TABLE IF NOT EXISTS ai_bot_orders(
        id TEXT PRIMARY KEY,
        execution_id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        symbol TEXT NOT NULL,
        side TEXT NOT NULL,
        volume NUMERIC(18,8) NOT NULL,
        stop_loss NUMERIC(20,8) NOT NULL,
        take_profit NUMERIC(20,8) NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        external_order_id TEXT,
        external_position_id TEXT,
        detail TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS ai_bot_signals(
        id TEXT PRIMARY KEY,
        strategy_key TEXT NOT NULL,
        strategy_version INTEGER,
        symbol TEXT NOT NULL DEFAULT '',
        side TEXT,
        price NUMERIC(20,8),
        status TEXT NOT NULL DEFAULT 'pending',
        reason TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE ai_bot_signals ADD COLUMN IF NOT EXISTS confidence NUMERIC(6,4);
      ALTER TABLE ai_bot_signals ADD COLUMN IF NOT EXISTS stop_loss NUMERIC(20,8);
      ALTER TABLE ai_bot_signals ADD COLUMN IF NOT EXISTS take_profit NUMERIC(20,8);
      ALTER TABLE ai_bot_orders ADD COLUMN IF NOT EXISTS signal_id TEXT;
      ALTER TABLE ai_bot_orders ADD COLUMN IF NOT EXISTS strategy_key TEXT;
      CREATE TABLE IF NOT EXISTS ai_bot_positions(
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        external_position_id TEXT NOT NULL,
        symbol TEXT NOT NULL DEFAULT '',
        side TEXT NOT NULL DEFAULT 'BUY',
        volume NUMERIC(18,8) NOT NULL DEFAULT 0,
        open_price NUMERIC(20,8),
        current_price NUMERIC(20,8),
        stop_loss NUMERIC(20,8),
        take_profit NUMERIC(20,8),
        profit NUMERIC(20,8) NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'open',
        realized_profit NUMERIC(20,8),
        realized_source TEXT NOT NULL DEFAULT '',
        opened_at TIMESTAMPTZ,
        closed_at TIMESTAMPTZ,
        last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(account_id, external_position_id)
      );
      CREATE INDEX IF NOT EXISTS ai_bot_positions_account_idx ON ai_bot_positions(account_id, status);
      CREATE TABLE IF NOT EXISTS ai_bot_performance(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        day DATE NOT NULL,
        balance NUMERIC(20,8),
        equity NUMERIC(20,8),
        day_start_balance NUMERIC(20,8),
        realized_pnl NUMERIC(20,8) NOT NULL DEFAULT 0,
        floating_pnl NUMERIC(20,8) NOT NULL DEFAULT 0,
        peak_equity NUMERIC(20,8),
        drawdown_pct NUMERIC(10,4) NOT NULL DEFAULT 0,
        open_positions INTEGER NOT NULL DEFAULT 0,
        closed_trades INTEGER NOT NULL DEFAULT 0,
        winning_trades INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(account_id, day)
      );
      CREATE INDEX IF NOT EXISTS ai_bot_performance_account_idx ON ai_bot_performance(account_id, day DESC);
      CREATE TABLE IF NOT EXISTS ai_bot_audit_logs(
        id BIGSERIAL PRIMARY KEY,
        actor TEXT NOT NULL DEFAULT 'system',
        action TEXT NOT NULL,
        target_user_id TEXT,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS ai_bot_audit_created_idx ON ai_bot_audit_logs(created_at DESC);
      CREATE TABLE IF NOT EXISTS ai_bot_events(
        id BIGSERIAL PRIMARY KEY,
        account_id TEXT,
        user_id TEXT,
        event_type TEXT NOT NULL,
        message TEXT NOT NULL DEFAULT '',
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;
    // node-postgres extended protocol rejects multiple SQL commands in one
    // parameterized query. Run each DDL statement independently, then seed
    // the global profile with its own parameterized statement.
    for (const statement of schemaSql.split(';').map((part) => part.trim()).filter(Boolean)) {
      await d.query(statement);
    }
    await d.query(
      `INSERT INTO ai_bot_risk_profiles(id, scope, risk_per_trade_pct, max_daily_loss_pct, max_drawdown_pct, max_open_positions, updated_by)
       VALUES('global', 'global', $1, $2, $3, $4, 'system-seed')
       ON CONFLICT(id) DO NOTHING`,
      [
        AI_TRADER_DEFAULT_RISK.riskPerTradePct,
        AI_TRADER_DEFAULT_RISK.maxDailyLossPct,
        AI_TRADER_DEFAULT_RISK.maxDrawdownPct,
        AI_TRADER_DEFAULT_RISK.maxOpenPositions,
      ],
    );
    for (const seed of AI_TRADER_STRATEGY_SEEDS) {
      await d.query(
        `INSERT INTO ai_bot_strategies(id, strategy_key, version, title, params, enabled, is_active, published_by)
         VALUES($1, $2, 1, $3, $4, FALSE, TRUE, 'system-seed')
         ON CONFLICT(strategy_key, version) DO NOTHING`,
        [`ai_strat_${seed.key}_v1`, seed.key, seed.title, JSON.stringify(seed.params)],
      );
    }
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

type AccountRow = Record<string, any>;

export function shapeAccountRow(row: AccountRow): Record<string, unknown> {
  return {
    id: row.id,
    platform: row.platform,
    provider: row.provider || 'metaapi',
    serverName: row.server_name || '',
    loginMasked: maskLogin(String(row.login || '')),
    loginLast4: row.login_last4 || '',
    accountType: row.account_type === 'live' ? 'live' : 'demo',
    status: row.status || 'pending',
    connectionStatus: row.connection_status || null,
    linked: Boolean(row.external_account_id),
    lastError: row.last_error || null,
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

async function audit(d: Db, actor: string, action: string, targetUserId: string | null, metadata: Record<string, unknown>) {
  await d.query(
    'INSERT INTO ai_bot_audit_logs(actor, action, target_user_id, metadata) VALUES($1,$2,$3,$4)',
    [actor, action, targetUserId, JSON.stringify(metadata)],
  );
}

async function recordEvent(d: Db, accountId: string | null, userId: string | null, type: string, message: string, metadata: Record<string, unknown> = {}) {
  await d.query(
    'INSERT INTO ai_bot_events(account_id, user_id, event_type, message, metadata) VALUES($1,$2,$3,$4,$5)',
    [accountId, userId, type, message.slice(0, 500), JSON.stringify(metadata)],
  );
}

async function loadAccounts(d: Db, userId: string): Promise<AccountRow[]> {
  const { rows } = await d.query(
    'SELECT * FROM ai_bot_accounts WHERE user_id=$1 ORDER BY created_at DESC',
    [userId],
  );
  return rows;
}

async function loadAccount(d: Db, id: string): Promise<AccountRow | null> {
  const { rows } = await d.query('SELECT * FROM ai_bot_accounts WHERE id=$1', [id]);
  return rows[0] || null;
}

async function loadPermissions(d: Db, userId: string): Promise<Record<string, { authorized: boolean; authorizedAt: unknown; revokedAt: unknown }>> {
  const { rows } = await d.query('SELECT * FROM ai_bot_permissions WHERE user_id=$1', [userId]);
  const out: Record<string, { authorized: boolean; authorizedAt: unknown; revokedAt: unknown }> = {};
  for (const row of rows) {
    out[String(row.platform)] = {
      authorized: Boolean(row.authorized),
      authorizedAt: row.authorized_at || null,
      revokedAt: row.revoked_at || null,
    };
  }
  return out;
}

async function setPermission(
  d: Db,
  userId: string,
  platform: string,
  authorized: boolean,
  source: string,
) {
  await d.query(
    `INSERT INTO ai_bot_permissions(user_id, platform, authorized, authorized_at, revoked_at, source, updated_at)
     VALUES($1,$2,$3, CASE WHEN $3 THEN NOW() ELSE NULL END, CASE WHEN $3 THEN NULL ELSE NOW() END, $4, NOW())
     ON CONFLICT(user_id, platform) DO UPDATE SET
       authorized=EXCLUDED.authorized,
       authorized_at=EXCLUDED.authorized_at,
       revoked_at=EXCLUDED.revoked_at,
       source=EXCLUDED.source,
       updated_at=NOW()`,
    [userId, platform, authorized, source],
  );
}

function shapeRiskRow(row: any): AiTraderRiskProfile {
  return clampRiskProfile({
    riskPerTradePct: Number(row?.risk_per_trade_pct ?? AI_TRADER_DEFAULT_RISK.riskPerTradePct),
    maxDailyLossPct: Number(row?.max_daily_loss_pct ?? AI_TRADER_DEFAULT_RISK.maxDailyLossPct),
    maxDrawdownPct: Number(row?.max_drawdown_pct ?? AI_TRADER_DEFAULT_RISK.maxDrawdownPct),
    maxOpenPositions: Number(row?.max_open_positions ?? AI_TRADER_DEFAULT_RISK.maxOpenPositions),
  });
}

async function loadRiskProfile(d: Db, scope: 'global' | 'user', userId?: string): Promise<AiTraderRiskProfile | null> {
  const { rows } = scope === 'global'
    ? await d.query("SELECT * FROM ai_bot_risk_profiles WHERE scope='global' LIMIT 1")
    : await d.query("SELECT * FROM ai_bot_risk_profiles WHERE scope='user' AND user_id=$1 LIMIT 1", [userId]);
  return rows[0] ? shapeRiskRow(rows[0]) : null;
}

async function loadEffectiveRisk(d: Db, userId: string): Promise<AiTraderRiskProfile> {
  const userProfile = await loadRiskProfile(d, 'user', userId).catch(() => null);
  if (userProfile) return userProfile;
  const global = await loadRiskProfile(d, 'global').catch(() => null);
  return global || { ...AI_TRADER_DEFAULT_RISK };
}

async function updateAccount(d: Db, id: string, patch: Record<string, unknown>) {
  const allowed: Record<string, string> = {
    status: 'status',
    connectionStatus: 'connection_status',
    externalAccountId: 'external_account_id',
    pendingTransactionId: 'pending_transaction_id',
    lastError: 'last_error',
  };
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, column] of Object.entries(allowed)) {
    if (key in patch) {
      values.push(patch[key]);
      sets.push(`${column}=$${values.length}`);
    }
  }
  if (!sets.length) return;
  values.push(id);
  await d.query(
    `UPDATE ai_bot_accounts SET ${sets.join(', ')}, updated_at=NOW() WHERE id=$${values.length}`,
    values,
  );
}

function mapConnectionStatus(summary: ReturnType<typeof summarizeMetaApiAccount>): string {
  if (summary.connectionStatus === 'CONNECTED') return 'connected';
  return 'connecting';
}

// ---------------------------------------------------------------------------
// Stage 3 signal engine wiring
// ---------------------------------------------------------------------------

/** Default watchlist for signal generation (internal LIVE_MARKETS symbols). */
export const AI_TRADER_DEFAULT_SIGNAL_SYMBOLS = [
  'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCHF', 'USDCAD', 'NZDUSD',
  'XAUUSD', 'XAGUSD', 'BTCUSD', 'ETHUSD',
];

/** A signal may only be generated from samples this fresh (Stage 3). */
export const AI_TRADER_SIGNAL_MAX_SAMPLE_AGE_MS = 5 * 60 * 1000;

export function aiTraderSignalSymbols(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = String(env.AI_TRADER_SYMBOLS || '').trim();
  if (!raw) return [...AI_TRADER_DEFAULT_SIGNAL_SYMBOLS];
  const parsed = raw.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  return parsed.length ? [...new Set(parsed)] : [...AI_TRADER_DEFAULT_SIGNAL_SYMBOLS];
}

export function aiTraderMinConfidence(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_MIN_CONFIDENCE);
  if (!Number.isFinite(n)) return 0.55;
  return Math.min(1, Math.max(0, n));
}

export function aiTraderSignalCooldownMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_SIGNAL_COOLDOWN_SECONDS);
  const seconds = Number.isFinite(n) && n >= 0 ? Math.min(3600, n) : 120;
  return seconds * 1000;
}

export function aiTraderSignalPollMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_SIGNAL_POLL_SECONDS);
  const seconds = Number.isFinite(n) && n > 0 ? Math.min(600, Math.max(5, Math.floor(n))) : 30;
  return seconds * 1000;
}

export interface AiTraderSignalCycleSummary {
  ran: boolean;
  reason?: string;
  ranAt: string;
  enabledStrategies: number;
  symbolsEvaluated: number;
  persisted: number;
  approved: number;
  rejected: number;
  skippedDuplicates: number;
  signals: Array<Record<string, unknown>>;
}

export function shapeSignalRow(row: any): Record<string, unknown> {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: row?.id ?? null,
    strategyKey: row?.strategy_key ?? '',
    strategyVersion: row?.strategy_version ?? null,
    symbol: row?.symbol ?? '',
    side: row?.side ?? null,
    price: num(row?.price),
    confidence: num(row?.confidence),
    stopLoss: num(row?.stop_loss),
    takeProfit: num(row?.take_profit),
    status: row?.status ?? 'pending',
    reason: row?.reason ?? '',
    createdAt: row?.created_at ?? null,
  };
}

// ---------------------------------------------------------------------------
// Stage 4 (risk) / Stage 5 (execution) / Stage 8 (performance) helpers
// ---------------------------------------------------------------------------

/** Scheduler-driven strategy execution requires this explicit env opt-in. */
export function aiTraderStrategyExecutionEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.AI_TRADER_STRATEGY_EXECUTION_ENABLED || '').toLowerCase() === 'true';
}

export function aiTraderSyncPollMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_SYNC_POLL_SECONDS);
  const seconds = Number.isFinite(n) && n > 0 ? Math.min(3600, Math.max(30, Math.floor(n))) : 300;
  return seconds * 1000;
}

export function aiTraderMaxExecutionAgeMs(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_SIGNAL_MAX_EXECUTION_AGE_MINUTES);
  const minutes = Number.isFinite(n) && n > 0 ? Math.min(1440, n) : 15;
  return minutes * 60 * 1000;
}

export function aiTraderMaxVolume(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_MAX_VOLUME);
  return Number.isFinite(n) && n > 0 ? Math.min(500, n) : 5;
}

export function aiTraderPipValueUsd(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_TRADER_PIP_VALUE_USD);
  return Number.isFinite(n) && n > 0 ? n : 10;
}

const PIP_SIZE_BY_SYMBOL: Map<string, number> = (() => {
  const map = new Map<string, number>();
  for (const instrument of CANONICAL_INSTRUMENTS) {
    if (instrument.pipSize && instrument.pipSize > 0) map.set(instrument.symbol.toUpperCase(), instrument.pipSize);
  }
  return map;
})();

export function pipSizeForSymbol(symbol: string): number {
  return PIP_SIZE_BY_SYMBOL.get(String(symbol || '').toUpperCase()) ?? 0.0001;
}

export interface AiTraderExecutionSummary {
  ran: boolean;
  reason?: string;
  ranAt: string;
  signalsConsidered: number;
  submitted: number;
  blocked: number;
  blockedMissingStops: number;
  failed: number;
  skippedNotConnected: number;
  skippedExpired: number;
  duplicates: number;
  orders: Array<Record<string, unknown>>;
}

export interface AiTraderSyncSummary {
  ran: boolean;
  reason?: string;
  ranAt: string;
  accountsSynced: number;
  accountsFailed: number;
  positionsOpen: number;
  positionsClosed: number;
}

export function shapeOrderRow(row: any): Record<string, unknown> {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: row?.id ?? null,
    executionId: row?.execution_id ?? null,
    signalId: row?.signal_id ?? null,
    strategyKey: row?.strategy_key ?? null,
    userId: row?.user_id ?? null,
    accountId: row?.account_id ?? null,
    symbol: row?.symbol ?? '',
    side: row?.side ?? null,
    volume: num(row?.volume),
    stopLoss: num(row?.stop_loss),
    takeProfit: num(row?.take_profit),
    status: row?.status ?? 'pending',
    externalOrderId: row?.external_order_id ?? null,
    externalPositionId: row?.external_position_id ?? null,
    detail: row?.detail ?? '',
    createdAt: row?.created_at ?? null,
    updatedAt: row?.updated_at ?? null,
  };
}

export function shapePositionRow(row: any): Record<string, unknown> {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: row?.id ?? null,
    accountId: row?.account_id ?? null,
    userId: row?.user_id ?? null,
    externalPositionId: row?.external_position_id ?? null,
    symbol: row?.symbol ?? '',
    side: row?.side ?? null,
    volume: num(row?.volume),
    openPrice: num(row?.open_price),
    currentPrice: num(row?.current_price),
    stopLoss: num(row?.stop_loss),
    takeProfit: num(row?.take_profit),
    profit: num(row?.profit),
    status: row?.status ?? 'open',
    realizedProfit: num(row?.realized_profit),
    realizedSource: row?.realized_source ?? '',
    openedAt: row?.opened_at ?? null,
    closedAt: row?.closed_at ?? null,
    lastSyncedAt: row?.last_synced_at ?? null,
  };
}

export function shapePerformanceRow(row: any): Record<string, unknown> {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: row?.id ?? null,
    userId: row?.user_id ?? null,
    accountId: row?.account_id ?? null,
    day: row?.day ?? null,
    balance: num(row?.balance),
    equity: num(row?.equity),
    dayStartBalance: num(row?.day_start_balance),
    realizedPnl: num(row?.realized_pnl),
    floatingPnl: num(row?.floating_pnl),
    peakEquity: num(row?.peak_equity),
    drawdownPct: num(row?.drawdown_pct),
    openPositions: row?.open_positions != null ? Number(row.open_positions) : null,
    closedTrades: row?.closed_trades != null ? Number(row.closed_trades) : null,
    winningTrades: row?.winning_trades != null ? Number(row.winning_trades) : null,
    updatedAt: row?.updated_at ?? null,
  };
}

type SignalRowLike = Record<string, any>;

function parseStrategyParams(raw: unknown): Record<string, any> {
  if (raw && typeof raw === 'object') return raw as Record<string, any>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

export interface AiTraderControlPlaneDeps {
  pool?: Db | null;
  provider?: AiTraderProvider;
  env?: NodeJS.ProcessEnv;
  /** Dense sample store; defaults to the process-wide store fed by server.ts. */
  sampleStore?: AiTraderSampleStore;
  /** Symbols the signal cycle evaluates; defaults to AI_TRADER_SYMBOLS / majors. */
  signalSymbols?: string[];
  /** Start the periodic signal scheduler. Default true; tests pass false. */
  startSignalScheduler?: boolean;
}

export function registerAiTraderControlPlane(app: Express, deps: AiTraderControlPlaneDeps = {}): void {
  const env = deps.env || process.env;
  const provider = deps.provider || resolveAiTraderProvider(env);
  const providerConfigured = isMetaApiConfigured(provider);
  const sampleStore = deps.sampleStore || defaultAiTraderSampleStore;
  const signalSymbols = deps.signalSymbols?.length
    ? deps.signalSymbols.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
    : aiTraderSignalSymbols(env);
  const lastSignalPersistedAt = new Map<string, number>();
  let signalCycleRunning = false;
  let executionCycleRunning = false;
  let syncCycleRunning = false;

  /**
   * One Stage 3 signal cycle: enabled strategies × dense samples → candidate
   * signals → cross-strategy reconciliation → persisted ai_bot_signals rows.
   * Signals are advisory records at this stage; nothing here trades
   * (execution stays behind evaluateExecutionGate for Stage 4/5).
   */
  async function runSignalCycle(actor?: string): Promise<AiTraderSignalCycleSummary> {
    const ranAt = new Date().toISOString();
    const empty: AiTraderSignalCycleSummary = {
      ran: false, ranAt, enabledStrategies: 0, symbolsEvaluated: 0,
      persisted: 0, approved: 0, rejected: 0, skippedDuplicates: 0, signals: [],
    };
    if (signalCycleRunning) return { ...empty, ran: true, reason: 'cycle_already_running' };
    const d = getPool();
    if (!d) return { ...empty, reason: 'database_unavailable' };
    signalCycleRunning = true;
    try {
      await ensureSchema(d);
      const { rows } = await d.query(
        'SELECT strategy_key, version, params, enabled FROM ai_bot_strategies WHERE enabled=TRUE AND is_active=TRUE ORDER BY strategy_key',
      );
      const strategies: StrategyConfigLite[] = rows
        .filter((r: any) => r.enabled !== false)
        .map((r: any) => ({
          key: String(r.strategy_key),
          version: Number(r.version || 1),
          params: parseStrategyParams(r.params),
        }));
      if (!strategies.length) {
        return { ...empty, ran: true, reason: 'no_enabled_strategies', enabledStrategies: 0 };
      }
      const nowMs = Date.now();
      const minConfidence = aiTraderMinConfidence(env);
      const cooldownMs = aiTraderSignalCooldownMs(env);
      const persistedSignals: Array<Record<string, unknown>> = [];
      let symbolsEvaluated = 0;
      let approved = 0;
      let rejected = 0;
      let skippedDuplicates = 0;

      for (const symbol of signalSymbols) {
        const samples = sampleStore.samplesFor(symbol, { nowMs });
        if (samples.length < 2) continue;
        const latest = samples[samples.length - 1]!;
        if (nowMs - latest.ts > AI_TRADER_SIGNAL_MAX_SAMPLE_AGE_MS) continue;
        symbolsEvaluated += 1;
        const raw = generateStrategySignals({ symbol, price: latest.price, samples, nowMs, strategies });
        if (!raw.length) continue;
        const reconciled = reconcileSignals(raw, { minConfidence });
        for (const signal of reconciled) {
          const dedupeKey = `${signal.strategyKey}:v${signal.strategyVersion}:${symbol}:${signal.side}`;
          const lastAt = lastSignalPersistedAt.get(dedupeKey) || 0;
          if (cooldownMs > 0 && nowMs - lastAt < cooldownMs) {
            skippedDuplicates += 1;
            continue;
          }
          const id = `ai_sig_${signal.strategyKey}_${symbol}_${signal.side}_${nowMs.toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
          await d.query(
            `INSERT INTO ai_bot_signals(id, strategy_key, strategy_version, symbol, side, price, status, reason, confidence, stop_loss, take_profit)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
            [id, signal.strategyKey, signal.strategyVersion, symbol, signal.side, signal.price, signal.status, signal.reason, signal.confidence, signal.stopLoss, signal.takeProfit],
          );
          lastSignalPersistedAt.set(dedupeKey, nowMs);
          if (signal.status === 'approved') approved += 1; else rejected += 1;
          persistedSignals.push({
            id, strategyKey: signal.strategyKey, strategyVersion: signal.strategyVersion,
            symbol, side: signal.side, price: signal.price, confidence: signal.confidence,
            stopLoss: signal.stopLoss, takeProfit: signal.takeProfit,
            status: signal.status, reason: signal.reason, createdAt: ranAt,
          });
        }
      }

      if (persistedSignals.length) {
        await recordEvent(d, null, null, 'signal_cycle', `AI Trader signal cycle persisted ${persistedSignals.length} signal(s) (${approved} approved, ${rejected} rejected).`, { approved, rejected, skippedDuplicates });
      }
      if (actor) {
        await audit(d, actor, 'AI_TRADER_SIGNAL_CYCLE_RUN', null, { persisted: persistedSignals.length, approved, rejected, skippedDuplicates, symbolsEvaluated });
      }
      return {
        ran: true, ranAt, enabledStrategies: strategies.length, symbolsEvaluated,
        persisted: persistedSignals.length, approved, rejected, skippedDuplicates,
        signals: persistedSignals,
      };
    } finally {
      signalCycleRunning = false;
    }
  }

  // -- Stage 8: account/position sync + performance ---------------------------

  function positionNumber(...values: unknown[]): number | null {
    for (const value of values) {
      const n = Number(value);
      if (value !== null && value !== undefined && Number.isFinite(n)) return n;
    }
    return null;
  }

  function positionOpenedAt(raw: any): string {
    const candidates = [raw?.timeMsc, raw?.time, raw?.openedAt, raw?.openTime];
    for (const candidate of candidates) {
      const n = Number(candidate);
      if (Number.isFinite(n) && n > 0) return new Date(n > 1e12 ? n : n * 1000).toISOString();
      if (typeof candidate === 'string' && candidate && !Number.isNaN(Date.parse(candidate))) return new Date(candidate).toISOString();
    }
    return new Date().toISOString();
  }

  async function recomputePerformance(d: Db, accountRow: AccountRow, info: any): Promise<void> {
    const accountId = String(accountRow.id);
    const balance = positionNumber(info?.balance);
    const equity = positionNumber(info?.equity) ?? balance;
    const prevToday = await d.query(
      'SELECT day_start_balance, peak_equity FROM ai_bot_performance WHERE account_id=$1 AND day=CURRENT_DATE LIMIT 1',
      [accountId],
    );
    const dayStartBalance = positionNumber(prevToday.rows[0]?.day_start_balance) ?? balance ?? 0;
    const peakRows = await d.query(
      'SELECT COALESCE(MAX(peak_equity),0) AS peak FROM ai_bot_performance WHERE account_id=$1',
      [accountId],
    );
    const priorPeak = Math.max(Number(prevToday.rows[0]?.peak_equity || 0), Number(peakRows.rows[0]?.peak || 0));
    const peakEquity = Math.max(priorPeak, equity && Number.isFinite(equity) ? equity : 0);

    const agg = await d.query(
      `SELECT
         COALESCE(SUM(realized_profit),0) AS realized,
         COUNT(*) FILTER (WHERE realized_profit > 0) AS wins,
         COUNT(*) AS closed_count
       FROM ai_bot_positions
       WHERE account_id=$1 AND status='closed' AND closed_at::date = CURRENT_DATE`,
      [accountId],
    );
    const openRows = await d.query(
      "SELECT COUNT(*)::int AS open_count, COALESCE(SUM(profit),0) AS floating FROM ai_bot_positions WHERE account_id=$1 AND status='open'",
      [accountId],
    );
    const realizedPnl = Number(agg.rows[0]?.realized || 0);
    const floatingPnl = Number(openRows.rows[0]?.floating || 0);
    const drawdownPct = equity !== null && equity !== undefined ? drawdownPctFromPeak(equity, peakEquity) : 0;
    const today = new Date().toISOString().slice(0, 10);
    await d.query(
      `INSERT INTO ai_bot_performance(id, user_id, account_id, day, balance, equity, day_start_balance, realized_pnl, floating_pnl, peak_equity, drawdown_pct, open_positions, closed_trades, winning_trades, updated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
       ON CONFLICT(account_id, day) DO UPDATE SET
         balance=EXCLUDED.balance, equity=EXCLUDED.equity, realized_pnl=EXCLUDED.realized_pnl,
         floating_pnl=EXCLUDED.floating_pnl, peak_equity=EXCLUDED.peak_equity, drawdown_pct=EXCLUDED.drawdown_pct,
         open_positions=EXCLUDED.open_positions, closed_trades=EXCLUDED.closed_trades,
         winning_trades=EXCLUDED.winning_trades, updated_at=NOW()`,
      [
        `aiperf_${accountId}_${today}`, String(accountRow.user_id), accountId, today,
        balance, equity, dayStartBalance, realizedPnl, floatingPnl, peakEquity || null,
        drawdownPct, Number(openRows.rows[0]?.open_count || 0),
        Number(agg.rows[0]?.closed_count || 0), Number(agg.rows[0]?.wins || 0),
      ],
    );
  }

  async function syncOneAccount(d: Db, accountRow: AccountRow): Promise<{ open: number; closed: number }> {
    const externalId = String(accountRow.external_account_id || '');
    const info = await provider.getAccountInformation(externalId);
    const livePositions: any[] = await provider.getPositions(externalId);
    const liveIds = new Set<string>();
    let open = 0;

    for (const raw of livePositions) {
      const externalPositionId = String(raw?.id ?? '');
      if (!externalPositionId) continue;
      liveIds.add(externalPositionId);
      open += 1;
      const side = typeof raw?.type === 'string' && raw.type.includes('SELL') ? 'SELL' : 'BUY';
      await d.query(
        `INSERT INTO ai_bot_positions(id, account_id, user_id, external_position_id, symbol, side, volume, open_price, current_price, stop_loss, take_profit, profit, status, opened_at, last_synced_at)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'open',$13,NOW())
         ON CONFLICT(account_id, external_position_id) DO UPDATE SET
           symbol=EXCLUDED.symbol, side=EXCLUDED.side, volume=EXCLUDED.volume,
           open_price=COALESCE(ai_bot_positions.open_price, EXCLUDED.open_price),
           current_price=EXCLUDED.current_price, stop_loss=EXCLUDED.stop_loss,
           take_profit=EXCLUDED.take_profit, profit=EXCLUDED.profit,
           last_synced_at=EXCLUDED.last_synced_at, updated_at=NOW()`,
        [
          `aipos_${accountRow.id}_${externalPositionId}`.slice(0, 120),
          String(accountRow.id), String(accountRow.user_id), externalPositionId,
          String(raw?.symbol || ''), side,
          positionNumber(raw?.volume) ?? 0,
          positionNumber(raw?.openPrice, raw?.priceOpen),
          positionNumber(raw?.currentPrice, raw?.priceCurrent),
          positionNumber(raw?.stopLoss),
          positionNumber(raw?.takeProfit),
          positionNumber(raw?.profit) ?? 0,
          positionOpenedAt(raw),
        ],
      );
    }

    // Positions that vanished from the broker are closed: realize profit from
    // broker history-deals when available, else the last synced snapshot
    // (labelled honestly in realized_source).
    const previouslyOpen = await d.query(
      "SELECT external_position_id, profit FROM ai_bot_positions WHERE account_id=$1 AND status='open'",
      [String(accountRow.id)],
    );
    let closed = 0;
    for (const row of previouslyOpen.rows) {
      const externalPositionId = String(row.external_position_id);
      if (liveIds.has(externalPositionId)) continue;
      let realized: number | null = null;
      let source = 'last_sync_snapshot';
      try {
        const deals: any[] = await provider.getPositionHistory(externalId, externalPositionId);
        let sum = 0;
        let found = false;
        for (const deal of deals) {
          const profit = Number(deal?.profit);
          if (Number.isFinite(profit)) { sum += profit; found = true; }
        }
        if (found) { realized = sum; source = 'history_deals'; }
      } catch {
        realized = null; // fall through to last snapshot below
      }
      if (realized === null) realized = Number(row.profit || 0);
      await d.query(
        "UPDATE ai_bot_positions SET status='closed', realized_profit=$2, realized_source=$3, closed_at=NOW(), last_synced_at=NOW(), updated_at=NOW() WHERE account_id=$1 AND external_position_id=$4",
        [String(accountRow.id), realized, source, externalPositionId],
      );
      closed += 1;
    }

    await recomputePerformance(d, accountRow, info);
    await recordEvent(d, String(accountRow.id), String(accountRow.user_id), 'account_synced', `Synced ${open} open position(s), closed ${closed}.`, { open, closed });
    return { open, closed };
  }

  async function runSyncCycle(actor?: string): Promise<AiTraderSyncSummary> {
    const ranAt = new Date().toISOString();
    const empty: AiTraderSyncSummary = { ran: false, ranAt, accountsSynced: 0, accountsFailed: 0, positionsOpen: 0, positionsClosed: 0 };
    if (syncCycleRunning) return { ...empty, ran: true, reason: 'sync_already_running' };
    const d = getPool();
    if (!d) return { ...empty, reason: 'database_unavailable' };
    syncCycleRunning = true;
    try {
      await ensureSchema(d);
      const { rows } = await d.query(
        "SELECT * FROM ai_bot_accounts WHERE status='connected' AND external_account_id IS NOT NULL ORDER BY created_at ASC LIMIT 200",
      );
      let synced = 0;
      let failed = 0;
      let positionsOpen = 0;
      let positionsClosed = 0;
      for (const row of rows) {
        try {
          const result = await syncOneAccount(d, row);
          synced += 1;
          positionsOpen += result.open;
          positionsClosed += result.closed;
        } catch (error: any) {
          failed += 1;
          console.error('[Axi AI Trader] account sync failed:', String(row.id), error?.message || error);
          await recordEvent(d, String(row.id), String(row.user_id), 'sync_failed', String(error?.message || 'sync failed').slice(0, 500)).catch(() => undefined);
        }
      }
      if (actor) {
        await audit(d, actor, 'AI_TRADER_SYNC_RUN', null, { synced, failed, positionsOpen, positionsClosed });
      }
      return { ran: true, ranAt, accountsSynced: synced, accountsFailed: failed, positionsOpen, positionsClosed };
    } finally {
      syncCycleRunning = false;
    }
  }

  // -- Stage 5: strategy execution (approved signals → gated orders) ----------

  async function loadTodayPerformance(d: Db, accountId: string): Promise<any | null> {
    const { rows } = await d.query(
      'SELECT * FROM ai_bot_performance WHERE account_id=$1 AND day=CURRENT_DATE LIMIT 1',
      [accountId],
    );
    return rows[0] || null;
  }

  async function runExecutionCycle(actor?: string, manual = false): Promise<AiTraderExecutionSummary> {
    const ranAt = new Date().toISOString();
    const empty: AiTraderExecutionSummary = {
      ran: false, ranAt, signalsConsidered: 0, submitted: 0, blocked: 0,
      blockedMissingStops: 0, failed: 0, skippedNotConnected: 0, skippedExpired: 0,
      duplicates: 0, orders: [],
    };
    if (executionCycleRunning) return { ...empty, ran: true, reason: 'execution_already_running' };
    // Emergency stop first: with the kill switch on, nothing is even
    // considered for execution (aiTraderExecutionEnabled also folds the kill
    // switch in, but this names the real reason).
    if (aiTraderKillSwitchActive(env)) return { ...empty, ran: true, reason: 'kill_switch_active' };
    if (!aiTraderExecutionEnabled(env)) return { ...empty, ran: true, reason: 'execution_disabled' };
    if (!manual && !aiTraderStrategyExecutionEnabled(env)) return { ...empty, ran: true, reason: 'strategy_execution_disabled' };
    const d = getPool();
    if (!d) return { ...empty, reason: 'database_unavailable' };
    executionCycleRunning = true;
    try {
      await ensureSchema(d);
      // Fresh risk inputs (positions, daily P&L, drawdown) before any order.
      await runSyncCycle().catch(() => undefined);

      const signalRows = await d.query(
        "SELECT * FROM ai_bot_signals WHERE status='approved' ORDER BY created_at ASC LIMIT 200",
      );
      const strategyRows = await d.query(
        'SELECT strategy_key, enabled FROM ai_bot_strategies WHERE is_active=TRUE',
      );
      const strategyEnabled = new Map<string, boolean>();
      for (const row of strategyRows.rows) strategyEnabled.set(String(row.strategy_key), row.enabled === true || row.enabled === 'true');
      const accountRows = await d.query(
        "SELECT * FROM ai_bot_accounts WHERE status='connected' AND external_account_id IS NOT NULL ORDER BY created_at ASC LIMIT 200",
      );

      const nowMs = Date.now();
      const maxAgeMs = aiTraderMaxExecutionAgeMs(env);
      const maxVolume = aiTraderMaxVolume(env);
      const pipValue = aiTraderPipValueUsd(env);
      const killSwitch = aiTraderKillSwitchActive(env);
      const permissionsCache = new Map<string, any>();
      const infoCache = new Map<string, any>();
      const openCountCache = new Map<string, number>();
      const performanceCache = new Map<string, any | null>();
      const submittedByAccount = new Map<string, number>();
      const actedOrders: Array<Record<string, unknown>> = [];
      let submitted = 0;
      let blocked = 0;
      let blockedMissingStops = 0;
      let failed = 0;
      let skippedNotConnected = 0;
      let skippedExpired = 0;
      let duplicates = 0;
      let signalsConsidered = 0;

      const recordedExecutionIds = new Set<string>();
      for (const existing of (await d.query('SELECT execution_id FROM ai_bot_orders ORDER BY created_at DESC LIMIT 500')).rows) {
        recordedExecutionIds.add(String(existing.execution_id));
      }

      async function insertOrderRow(params: {
        executionId: string; accountRow: AccountRow; signal: any; volume: number;
        stopLoss: number; takeProfit: number; status: string; detail: string;
      }): Promise<boolean> {
        if (recordedExecutionIds.has(params.executionId)) return false;
        const orderId = `aiord_${crypto.randomUUID()}`;
        const inserted = await d.query(
          `INSERT INTO ai_bot_orders(id, execution_id, user_id, account_id, symbol, side, volume, stop_loss, take_profit, status, signal_id, strategy_key, detail)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT(execution_id) DO NOTHING RETURNING id`,
          [
            orderId, params.executionId, String(params.accountRow.user_id), String(params.accountRow.id),
            String(params.signal.symbol || ''), String(params.signal.side || ''),
            params.volume, params.stopLoss, params.takeProfit, params.status,
            params.signal.id ?? null, params.signal.strategy_key ?? params.signal.strategyKey ?? null,
            params.detail.slice(0, 500),
          ],
        );
        if (!inserted.rows.length) return false;
        recordedExecutionIds.add(params.executionId);
        return true;
      }

      for (const signal of signalRows.rows) {
        const createdMs = new Date(signal.created_at).getTime();
        if (!Number.isFinite(createdMs) || nowMs - createdMs > maxAgeMs) { skippedExpired += 1; continue; }
        const stopLoss = signal.stop_loss !== null && signal.stop_loss !== undefined ? Number(signal.stop_loss) : null;
        const takeProfit = signal.take_profit !== null && signal.take_profit !== undefined ? Number(signal.take_profit) : null;
        const price = Number(signal.price);
        const side = String(signal.side || '').toUpperCase() === 'SELL' ? 'SELL' : 'BUY';
        const strategyKey = String(signal.strategy_key || '');

        for (const accountRow of accountRows.rows) {
          signalsConsidered += 1;
          const accountId = String(accountRow.id);
          const userId = String(accountRow.user_id);
          const executionId = `sigexec_${signal.id}_${accountId}`.slice(0, 200);

          if (stopLoss === null || takeProfit === null || !Number.isFinite(price) || price <= 0) {
            blockedMissingStops += 1; // ai_bot_orders requires SL/TP; count, never fabricate
            continue;
          }

          if (!permissionsCache.has(userId)) permissionsCache.set(userId, await loadPermissions(d, userId));
          const permissions = permissionsCache.get(userId);
          const gate = evaluateExecutionGate({
            providerConfigured,
            executionEnabled: true,
            killSwitchActive: killSwitch,
            permissionAuthorized: Boolean(permissions?.[accountRow.platform]?.authorized),
            accountStatus: String(accountRow.status || ''),
            accountType: accountRow.account_type === 'live' ? 'live' : 'demo',
            demoOnly: !aiTraderLiveExecutionEnabled(env),
            strategyEnabled: strategyEnabled.get(strategyKey) === true,
          });
          if (!gate.allowed) {
            if (gate.blockedBy.length === 1 && gate.blockedBy[0] === 'account_not_connected') {
              skippedNotConnected += 1;
              continue;
            }
            const insertedBlocked = await insertOrderRow({
              executionId, accountRow, signal, volume: 0, stopLoss, takeProfit,
              status: 'blocked', detail: `Execution gate blocked: ${gate.blockedBy.join(', ')}`,
            });
            if (insertedBlocked) blocked += 1; else duplicates += 1;
            continue;
          }

          if (!infoCache.has(accountId)) {
            infoCache.set(accountId, await provider.getAccountInformation(String(accountRow.external_account_id)).catch(() => null));
          }
          const info = infoCache.get(accountId);
          const balance = Number(info?.balance);
          if (!Number.isFinite(balance) || balance <= 0) {
            const insertedBlocked = await insertOrderRow({
              executionId, accountRow, signal, volume: 0, stopLoss, takeProfit,
              status: 'blocked', detail: 'Execution blocked: account balance unavailable from provider at execution time.',
            });
            if (insertedBlocked) blocked += 1; else duplicates += 1;
            continue;
          }

          if (!openCountCache.has(accountId)) {
            const openRows = await d.query(
              "SELECT external_position_id FROM ai_bot_positions WHERE account_id=$1 AND status='open'",
              [accountId],
            );
            openCountCache.set(accountId, openRows.rows.length);
          }
          if (!performanceCache.has(accountId)) {
            performanceCache.set(accountId, await loadTodayPerformance(d, accountId));
          }
          const perf = performanceCache.get(accountId);
          const profile = await loadEffectiveRisk(d, userId);
          const risk: RiskEvaluation = evaluateRiskGate({
            profile,
            balance,
            openPositions: (openCountCache.get(accountId) || 0) + (submittedByAccount.get(accountId) || 0),
            dailyRealizedPnl: Number(perf?.realized_pnl || 0),
            dayStartBalance: Number(perf?.day_start_balance || balance),
            currentDrawdownPct: Number(perf?.drawdown_pct || 0),
            candidate: { symbol: String(signal.symbol || ''), side, price, stopLoss, takeProfit },
          }, {
            pipSize: pipSizeForSymbol(String(signal.symbol || '')),
            pipValuePerLotUsd: pipValue,
            maxVolume,
          });
          if (!risk.allowed || risk.volume === null) {
            const insertedBlocked = await insertOrderRow({
              executionId, accountRow, signal, volume: 0, stopLoss, takeProfit,
              status: 'blocked',
              detail: `Risk engine blocked: ${risk.blockedBy.join(', ')}${risk.notes.length ? ` — ${risk.notes.join(' ')}` : ''}`,
            });
            if (insertedBlocked) blocked += 1; else duplicates += 1;
            continue;
          }

          const inserted = await insertOrderRow({
            executionId, accountRow, signal, volume: risk.volume, stopLoss, takeProfit,
            status: 'pending', detail: `Strategy execution for signal ${signal.id} (risk ${risk.riskAmountUsd.toFixed(2)} USD, ${risk.stopDistancePips.toFixed(1)} pip stop).`,
          });
          if (!inserted) { duplicates += 1; continue; }
          const { rows: pendingRows } = await d.query('SELECT * FROM ai_bot_orders WHERE execution_id=$1', [executionId]);
          const orderId = String(pendingRows[0]?.id || '');

          try {
            const placed: any = await provider.placeMarketOrder(String(accountRow.external_account_id), {
              symbol: String(signal.symbol || ''), side, volume: risk.volume, stopLoss, takeProfit,
            });
            const detail = placed && typeof placed === 'object' ? JSON.stringify(placed).slice(0, 500) : '';
            await d.query(
              "UPDATE ai_bot_orders SET status='submitted', external_order_id=$2, external_position_id=$3, detail=$4, updated_at=NOW() WHERE id=$1",
              [orderId, placed?.orderId != null ? String(placed.orderId) : null, placed?.positionId != null ? String(placed.positionId) : placed?.orderId != null ? String(placed.orderId) : null, detail],
            );
            await recordEvent(d, accountId, userId, 'strategy_order_submitted', `${side} ${risk.volume} ${signal.symbol} submitted via MetaApi for signal ${signal.id}.`, { signalId: signal.id, strategyKey });
            submitted += 1;
            submittedByAccount.set(accountId, (submittedByAccount.get(accountId) || 0) + 1);
            actedOrders.push({ executionId, accountId, userId, symbol: signal.symbol, side, volume: risk.volume, status: 'submitted' });
          } catch (error: any) {
            const message = String(error?.message || 'MetaApi trade failed.');
            await d.query(
              "UPDATE ai_bot_orders SET status='failed', detail=$2, updated_at=NOW() WHERE id=$1",
              [orderId, message.slice(0, 500)],
            );
            await recordEvent(d, accountId, userId, 'strategy_order_failed', message, { signalId: signal.id, strategyKey });
            failed += 1;
            actedOrders.push({ executionId, accountId, userId, symbol: signal.symbol, side, volume: risk.volume, status: 'failed', detail: message.slice(0, 200) });
          }
        }
      }

      if (actor) {
        await audit(d, actor, 'AI_TRADER_EXECUTION_CYCLE_RUN', null, {
          manual, signalsConsidered, submitted, blocked, blockedMissingStops, failed, duplicates, skippedExpired, skippedNotConnected,
        });
      }
      return {
        ran: true, ranAt, signalsConsidered, submitted, blocked, blockedMissingStops,
        failed, skippedNotConnected, skippedExpired, duplicates, orders: actedOrders,
      };
    } finally {
      executionCycleRunning = false;
    }
  }

  // Periodic signal scheduler. Defaults ON for the production registration
  // (no injected pool); tests inject a fake pool and pass
  // startSignalScheduler:false, or force it with startSignalScheduler:true.
  // AI_TRADER_SIGNAL_SCHEDULER=false always wins.
  const schedulerWanted = deps.startSignalScheduler === true
    || (deps.startSignalScheduler !== false && deps.pool === undefined);
  const schedulerEnabled = schedulerWanted && String(env.AI_TRADER_SIGNAL_SCHEDULER ?? '').toLowerCase() !== 'false';
  if (schedulerEnabled) {
    const timer = setInterval(() => {
      runSignalCycle()
        .then(async () => {
          // Strategy execution only when the operator opted in via env;
          // the execution gate + risk engine still apply to every order.
          if (aiTraderStrategyExecutionEnabled(env)) await runExecutionCycle();
        })
        .catch((error: any) => {
          console.error('[Axi AI Trader] signal cycle failed:', error?.message || error);
        });
    }, aiTraderSignalPollMs(env));
    if (typeof (timer as any)?.unref === 'function') (timer as any).unref();

    const syncTimer = setInterval(() => {
      runSyncCycle().catch((error: any) => {
        console.error('[Axi AI Trader] sync cycle failed:', error?.message || error);
      });
    }, aiTraderSyncPollMs(env));
    if (typeof (syncTimer as any)?.unref === 'function') (syncTimer as any).unref();
  }

  const getPool = (): Db | null => (deps.pool !== undefined ? deps.pool : defaultPool());
  const unavailable = (res: any) => res.status(503).json({
    success: false,
    error: 'Axi AI Trader is unavailable right now (database not configured). No account was changed.',
  });

  /**
   * Drive a just-linked (or pending) account through MetaApi: create (or
   * resume an async create with the same transaction id), deploy when
   * needed, then read back the connection status. Returns the fresh row.
   */
  async function driveLink(d: Db, row: AccountRow, key: Buffer): Promise<AccountRow> {
    const password = decryptSecretWithKey(String(row.credentials_encrypted || ''), key);
    const magic = Number(row.magic || aiMagicFor(String(row.user_id), String(row.platform)));
    let externalId = row.external_account_id as string | null;

    if (!externalId) {
      const created = await provider.createAccount({
        name: `AxiTrades ${row.platform} ${maskLogin(String(row.login || ''))}`,
        login: String(row.login || ''),
        password,
        server: String(row.server_name || ''),
        platform: String(row.platform).toLowerCase() as 'mt4' | 'mt5',
        magic,
      }, row.pending_transaction_id || undefined);
      if (created.pending === true) {
        await updateAccount(d, row.id, {
          status: 'connecting',
          pendingTransactionId: created.transactionId,
          lastError: created.message || null,
        });
        await recordEvent(d, row.id, row.user_id, 'link_pending', 'MetaApi broker detection in progress; poll again with the same transaction.');
        return (await loadAccount(d, row.id)) || row;
      }
      externalId = (created as { id: string }).id;
      await updateAccount(d, row.id, { externalAccountId: externalId, pendingTransactionId: null });
      const createdState = (created as { state?: string }).state;
      if (createdState && createdState !== 'DEPLOYED') {
        await provider.deployAccount(externalId).catch(async (error: any) => {
          await recordEvent(d, row.id, row.user_id, 'deploy_failed', String(error?.message || 'deploy failed'));
        });
      }
    }

    const summary = await provider.getAccount(externalId);
    const status = mapConnectionStatus(summary);
    await updateAccount(d, row.id, { status, connectionStatus: summary.connectionStatus, lastError: null });
    await recordEvent(d, row.id, row.user_id, 'link_status', `MetaApi connection status: ${summary.connectionStatus || status}`, { status });
    return (await loadAccount(d, row.id)) || row;
  }

  // -- Customer: system status ---------------------------------------------
  app.get('/api/ai-trader/status', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      await ensureSchema(d);
      const [accounts, permissions, riskProfile, strategies] = await Promise.all([
        loadAccounts(d, userId),
        loadPermissions(d, userId),
        loadEffectiveRisk(d, userId),
        d.query("SELECT strategy_key, title, version, enabled FROM ai_bot_strategies WHERE is_active=TRUE ORDER BY strategy_key"),
      ]);
      return res.json({
        success: true,
        providerConfigured,
        encryptionConfigured: Boolean(encryptionKeyFromEnv(env)),
        executionEnabled: aiTraderExecutionEnabled(env) && providerConfigured,
        liveExecutionEnabled: aiTraderLiveExecutionEnabled(env) && providerConfigured,
        killSwitchActive: aiTraderKillSwitchActive(env),
        accounts: accounts.map(shapeAccountRow),
        permissions,
        riskProfile,
        hardLimits: AI_TRADER_HARD_LIMITS,
        strategies: strategies.rows.map((s: any) => ({
          key: s.strategy_key,
          title: s.title,
          version: s.version,
          enabled: Boolean(s.enabled),
        })),
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] status failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Axi AI Trader status could not be loaded.' });
    }
  });

  // -- Customer: link an MT4/MT5 account (the ONLY authorization path) -----
  app.post('/api/ai-trader/accounts', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    const validation = validateLinkInput((req.body || {}) as Record<string, unknown>);
    if (validation.ok === false) return res.status(400).json({ success: false, error: validation.error });
    const key = encryptionKeyFromEnv(env);
    if (!key) {
      return res.status(503).json({
        success: false,
        error: 'Axi AI Trader credential encryption is not configured (AI_TRADER_ENCRYPTION_KEY). No credentials were stored.',
      });
    }
    const { platform, server, login, password, accountType } = validation.value;
    const id = `ai_${crypto.randomUUID()}`;
    try {
      await ensureSchema(d);
      await d.query(
        `INSERT INTO ai_bot_accounts(id, user_id, user_email, platform, server_name, login, login_last4, credentials_encrypted, account_type, status, magic)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10)`,
        [id, userId, String(req.user?.email || ''), platform, server, login, login.slice(-4), encryptSecretWithKey(password, key), accountType, aiMagicFor(userId, platform)],
      );
      // The customer's own link action is the authorization. Administrators
      // have no endpoint that can create this grant.
      await setPermission(d, userId, platform, true, 'customer_link');
      await audit(d, String(req.user?.email || userId), 'AI_TRADER_ACCOUNT_LINKED', userId, { platform, server, loginLast4: login.slice(-4), accountType });
      const row = await loadAccount(d, id);
      if (!row) return res.status(500).json({ success: false, error: 'Linked account could not be loaded.' });

      if (!providerConfigured) {
        await recordEvent(d, id, userId, 'link_saved', 'Credentials saved encrypted; MetaApi token not configured yet.');
        return res.status(201).json({
          success: true,
          account: shapeAccountRow(row),
          providerConfigured: false,
          note: `Your ${platform} account details were saved encrypted. The cloud terminal activates once MetaApi is configured by AxiTrades.`,
        });
      }
      try {
        const fresh = await driveLink(d, row, key);
        return res.status(201).json({ success: true, account: shapeAccountRow(fresh), providerConfigured: true });
      } catch (error: any) {
        const message = error instanceof MetaApiNotConfigured ? 'MetaApi is not configured.' : String(error?.message || 'MetaApi linking failed.');
        await updateAccount(d, id, { status: 'error', lastError: message });
        await recordEvent(d, id, userId, 'link_failed', message);
        return res.status(502).json({
          success: false,
          error: `MetaApi could not link this account: ${message}`,
          account: shapeAccountRow((await loadAccount(d, id)) || row),
        });
      }
    } catch (error: any) {
      console.error('[Axi AI Trader] link failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Account linking failed. No credentials were exposed.' });
    }
  });

  // -- Customer: refresh connection status ---------------------------------
  app.post('/api/ai-trader/accounts/:id/refresh', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    try {
      await ensureSchema(d);
      const row = await loadAccount(d, String(req.params.id));
      if (!row || String(row.user_id) !== userId) return res.status(404).json({ success: false, error: 'Linked account not found.' });
      if (row.status === 'suspended') {
        return res.json({ success: true, account: shapeAccountRow(row), note: 'This account is suspended by an administrator.' });
      }
      if (!providerConfigured) {
        return res.json({ success: true, account: shapeAccountRow(row), providerConfigured: false });
      }
      const key = encryptionKeyFromEnv(env);
      if (!key) return res.status(503).json({ success: false, error: 'Credential encryption is not configured.' });
      try {
        const fresh = await driveLink(d, row, key);
        return res.json({ success: true, account: shapeAccountRow(fresh), providerConfigured: true });
      } catch (error: any) {
        const message = String(error?.message || 'MetaApi refresh failed.');
        await updateAccount(d, row.id, { lastError: message });
        await recordEvent(d, row.id, userId, 'refresh_failed', message);
        return res.status(502).json({ success: false, error: message, account: shapeAccountRow((await loadAccount(d, row.id)) || row) });
      }
    } catch (error: any) {
      console.error('[Axi AI Trader] refresh failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Connection refresh failed.' });
    }
  });

  // -- Customer: disconnect (permission kept until revoked) ----------------
  app.post('/api/ai-trader/accounts/:id/disconnect', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    try {
      await ensureSchema(d);
      const row = await loadAccount(d, String(req.params.id));
      if (!row || String(row.user_id) !== userId) return res.status(404).json({ success: false, error: 'Linked account not found.' });
      if (providerConfigured && row.external_account_id) {
        await provider.undeployAccount(String(row.external_account_id)).catch(() => undefined);
      }
      await updateAccount(d, row.id, { status: 'disconnected', connectionStatus: 'DISCONNECTED', lastError: null });
      await audit(d, String(req.user?.email || userId), 'AI_TRADER_ACCOUNT_DISCONNECTED', userId, { platform: row.platform });
      await recordEvent(d, row.id, userId, 'disconnected', 'Customer disconnected the cloud terminal.');
      return res.json({ success: true, account: shapeAccountRow((await loadAccount(d, row.id)) || row) });
    } catch (error: any) {
      console.error('[Axi AI Trader] disconnect failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Disconnect failed.' });
    }
  });

  // -- Customer: revoke automated-trading authorization --------------------
  app.post('/api/ai-trader/revoke', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    const platform = String(req.body?.platform || '').trim().toUpperCase();
    if (platform !== 'MT4' && platform !== 'MT5') return res.status(400).json({ success: false, error: 'Select MT4 or MT5.' });
    try {
      await ensureSchema(d);
      await setPermission(d, userId, platform, false, 'customer_revoke');
      const accounts = await loadAccounts(d, userId);
      for (const row of accounts.filter((a) => a.platform === platform)) {
        if (providerConfigured && row.external_account_id) {
          await provider.undeployAccount(String(row.external_account_id)).catch(() => undefined);
        }
        await updateAccount(d, row.id, { status: 'disconnected', connectionStatus: 'DISCONNECTED' });
        await recordEvent(d, row.id, userId, 'revoked', 'Customer revoked automated-trading authorization.');
      }
      await audit(d, String(req.user?.email || userId), 'AI_TRADER_AUTHORIZATION_REVOKED', userId, { platform });
      return res.json({ success: true, permissions: await loadPermissions(d, userId) });
    } catch (error: any) {
      console.error('[Axi AI Trader] revoke failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Authorization could not be revoked.' });
    }
  });

  // -- Customer: live snapshot (MetaApi account-information + positions) --
  app.get('/api/ai-trader/accounts/:id/snapshot', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    try {
      await ensureSchema(d);
      const row = await loadAccount(d, String(req.params.id));
      if (!row || String(row.user_id) !== userId) return res.status(404).json({ success: false, error: 'Linked account not found.' });
      if (!providerConfigured || !row.external_account_id) {
        return res.status(409).json({ success: false, error: 'The cloud terminal is not connected yet.', account: shapeAccountRow(row) });
      }
      if (row.status !== 'connected') {
        return res.status(409).json({ success: false, error: `Account status is "${row.status}". Refresh the connection first.`, account: shapeAccountRow(row) });
      }
      const [info, positions] = await Promise.all([
        provider.getAccountInformation(String(row.external_account_id)),
        provider.getPositions(String(row.external_account_id)),
      ]);
      return res.set('Cache-Control', 'no-store').json({
        success: true,
        account: {
          login: info?.login != null ? String(info.login) : null,
          server: info?.server || row.server_name,
          broker: info?.broker || null,
          currency: info?.currency || null,
          balance: info?.balance ?? null,
          equity: info?.equity ?? null,
          margin: info?.margin ?? null,
          freeMargin: info?.freeMargin ?? null,
          marginLevel: info?.marginLevel ?? null,
          leverage: info?.leverage ?? null,
          tradeAllowed: info?.tradeAllowed ?? null,
          type: info?.type || null,
        },
        positions: positions.map((p: any) => ({
          id: String(p?.id ?? ''),
          symbol: p?.symbol || '',
          type: p?.type || '',
          volume: p?.volume ?? null,
          openPrice: p?.openPrice ?? null,
          currentPrice: p?.currentPrice ?? null,
          stopLoss: p?.stopLoss ?? null,
          takeProfit: p?.takeProfit ?? null,
          profit: p?.profit ?? null,
          swap: p?.swap ?? null,
        })),
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] snapshot failed:', error?.message || error);
      return res.status(502).json({ success: false, error: 'Live account snapshot could not be loaded from MetaApi.' });
    }
  });

  // -- Customer: guarded demo test order (Stage-5 harness) -----------------
  app.post('/api/ai-trader/accounts/:id/demo-order', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const executionId = String(body.executionId || '').trim().slice(0, 80);
    if (!executionId) return res.status(400).json({ success: false, error: 'A unique executionId is required for every order (idempotency).' });
    const symbol = normalizeMarketSymbol(String(body.symbol || '').trim());
    const side = String(body.side || '').trim().toUpperCase();
    const volume = Number(body.volume);
    const stopLoss = Number(body.stopLoss);
    const takeProfit = Number(body.takeProfit);
    if (!symbol) return res.status(400).json({ success: false, error: 'Select a valid symbol.' });
    if (side !== 'BUY' && side !== 'SELL') return res.status(400).json({ success: false, error: 'Side must be BUY or SELL.' });
    if (!Number.isFinite(volume) || volume < 0.01 || volume > 1) return res.status(400).json({ success: false, error: 'Volume must be between 0.01 and 1 lot for the demo test order.' });
    if (!Number.isFinite(stopLoss) || stopLoss <= 0 || !Number.isFinite(takeProfit) || takeProfit <= 0) {
      return res.status(400).json({ success: false, error: 'Every AI Trader order requires both a stop-loss and a take-profit.' });
    }
    try {
      await ensureSchema(d);
      const row = await loadAccount(d, String(req.params.id));
      if (!row || String(row.user_id) !== userId) return res.status(404).json({ success: false, error: 'Linked account not found.' });
      const permissions = await loadPermissions(d, userId);
      const gate = evaluateExecutionGate({
        providerConfigured,
        executionEnabled: aiTraderExecutionEnabled(env),
        killSwitchActive: aiTraderKillSwitchActive(env),
        permissionAuthorized: Boolean(permissions[row.platform]?.authorized),
        accountStatus: String(row.status || ''),
        accountType: row.account_type === 'live' ? 'live' : 'demo',
        demoOnly: true,
      });
      if (!gate.allowed) {
        return res.status(403).json({ success: false, error: 'Execution blocked by safety gates.', blockedBy: gate.blockedBy });
      }

      // Idempotency first: record intent under the unique execution_id. A
      // retry (reconnect, timeout, double click) returns the existing order
      // instead of placing a second one.
      const orderId = `aiord_${crypto.randomUUID()}`;
      const inserted = await d.query(
        `INSERT INTO ai_bot_orders(id, execution_id, user_id, account_id, symbol, side, volume, stop_loss, take_profit, status)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending')
         ON CONFLICT(execution_id) DO NOTHING RETURNING id`,
        [orderId, executionId, userId, row.id, symbol, side, volume, stopLoss, takeProfit],
      );
      if (!inserted.rows.length) {
        const existing = await d.query('SELECT * FROM ai_bot_orders WHERE execution_id=$1', [executionId]);
        return res.json({ success: true, duplicate: true, order: existing.rows[0] || null });
      }

      try {
        const placed: any = await provider.placeMarketOrder(String(row.external_account_id), {
          symbol, side: side as 'BUY' | 'SELL', volume, stopLoss, takeProfit,
        });
        const detail = placed && typeof placed === 'object' ? JSON.stringify(placed).slice(0, 500) : '';
        await d.query(
          "UPDATE ai_bot_orders SET status='submitted', external_order_id=$2, external_position_id=$3, detail=$4, updated_at=NOW() WHERE id=$1",
          [orderId, placed?.orderId != null ? String(placed.orderId) : null, placed?.positionId != null ? String(placed.positionId) : placed?.orderId != null ? String(placed.orderId) : null, detail],
        );
        await recordEvent(d, row.id, userId, 'demo_order_submitted', `${side} ${volume} ${symbol} submitted via MetaApi.`);
        const { rows } = await d.query('SELECT * FROM ai_bot_orders WHERE id=$1', [orderId]);
        return res.status(201).json({ success: true, order: rows[0] || null });
      } catch (error: any) {
        const message = String(error?.message || 'MetaApi trade failed.');
        await d.query(
          "UPDATE ai_bot_orders SET status='failed', detail=$2, updated_at=NOW() WHERE id=$1",
          [orderId, message.slice(0, 500)],
        );
        await recordEvent(d, row.id, userId, 'demo_order_failed', message);
        return res.status(502).json({ success: false, error: message });
      }
    } catch (error: any) {
      console.error('[Axi AI Trader] demo-order failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Demo test order could not be processed.' });
    }
  });

  // -- Admin: connected accounts -------------------------------------------
  app.get('/api/admin/ai-trader/accounts', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      await ensureSchema(d);
      const { rows } = await d.query('SELECT * FROM ai_bot_accounts ORDER BY created_at DESC LIMIT 200');
      const enriched = [];
      for (const row of rows) {
        const permissions = await loadPermissions(d, String(row.user_id)).catch(() => ({}));
        enriched.push({
          ...shapeAccountRow(row),
          userId: row.user_id,
          userEmail: row.user_email || '',
          authorized: Boolean(permissions[row.platform]?.authorized),
        });
      }
      return res.json({
        success: true,
        accounts: enriched,
        providerConfigured,
        executionEnabled: aiTraderExecutionEnabled(env) && providerConfigured,
        liveExecutionEnabled: aiTraderLiveExecutionEnabled(env) && providerConfigured,
        killSwitchActive: aiTraderKillSwitchActive(env),
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] admin accounts failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Connected accounts could not be loaded.' });
    }
  });

  app.post('/api/admin/ai-trader/accounts/:id/suspend', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      await ensureSchema(d);
      const row = await loadAccount(d, String(req.params.id));
      if (!row) return res.status(404).json({ success: false, error: 'Linked account not found.' });
      await updateAccount(d, row.id, { status: 'suspended' });
      await audit(d, String(req.adminEmail || 'admin'), 'AI_TRADER_ACCOUNT_SUSPENDED', String(row.user_id), { accountId: row.id, platform: row.platform });
      await recordEvent(d, row.id, String(row.user_id), 'suspended', 'Suspended by an administrator.');
      return res.json({ success: true, account: shapeAccountRow((await loadAccount(d, row.id)) || row) });
    } catch (error: any) {
      console.error('[Axi AI Trader] suspend failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Account could not be suspended.' });
    }
  });

  app.post('/api/admin/ai-trader/accounts/:id/resume', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      await ensureSchema(d);
      const row = await loadAccount(d, String(req.params.id));
      if (!row) return res.status(404).json({ success: false, error: 'Linked account not found.' });
      // Resume lands in 'disconnected' — the customer refreshes to reconnect.
      // Crucially this does NOT touch the customer's permission grant.
      await updateAccount(d, row.id, { status: 'disconnected' });
      await audit(d, String(req.adminEmail || 'admin'), 'AI_TRADER_ACCOUNT_RESUMED', String(row.user_id), { accountId: row.id, platform: row.platform });
      await recordEvent(d, row.id, String(row.user_id), 'resumed', 'Suspension lifted by an administrator; customer must refresh to reconnect.');
      return res.json({ success: true, account: shapeAccountRow((await loadAccount(d, row.id)) || row) });
    } catch (error: any) {
      console.error('[Axi AI Trader] resume failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Account could not be resumed.' });
    }
  });

  // -- Admin: strategies (publish versions, enable/disable) -----------------
  app.get('/api/admin/ai-trader/strategies', requireAdmin, async (_req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      await ensureSchema(d);
      const { rows } = await d.query('SELECT * FROM ai_bot_strategies ORDER BY strategy_key, version DESC');
      return res.json({
        success: true,
        strategies: rows.map((s: any) => ({
          id: s.id,
          key: s.strategy_key,
          version: s.version,
          title: s.title,
          params: s.params || {},
          enabled: Boolean(s.enabled),
          isActive: Boolean(s.is_active),
          publishedBy: s.published_by || '',
          publishedAt: s.published_at || null,
        })),
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] admin strategies failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Strategies could not be loaded.' });
    }
  });

  app.post('/api/admin/ai-trader/strategies', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const key = String(req.body?.strategyKey || '').trim();
    const seed = AI_TRADER_STRATEGY_SEEDS.find((s) => s.key === key);
    if (!seed) return res.status(400).json({ success: false, error: `Unknown strategy. Allowed: ${AI_TRADER_STRATEGY_SEEDS.map((s) => s.key).join(', ')}.` });
    const title = String(req.body?.title || seed.title).trim().slice(0, 120) || seed.title;
    const params = req.body?.params;
    if (params !== undefined && (typeof params !== 'object' || params === null || Array.isArray(params))) {
      return res.status(400).json({ success: false, error: 'Strategy params must be a JSON object.' });
    }
    try {
      await ensureSchema(d);
      const { rows } = await d.query(
        'SELECT COALESCE(MAX(version),0)::int AS max_version FROM ai_bot_strategies WHERE strategy_key=$1',
        [key],
      );
      const version = Number(rows[0]?.max_version || 0) + 1;
      await d.query('UPDATE ai_bot_strategies SET is_active=FALSE WHERE strategy_key=$1', [key]);
      const id = `ai_strat_${key}_v${version}`;
      await d.query(
        `INSERT INTO ai_bot_strategies(id, strategy_key, version, title, params, enabled, is_active, published_by)
         VALUES($1,$2,$3,$4,$5,FALSE,TRUE,$6)`,
        [id, key, version, title, JSON.stringify(params ?? seed.params), String(req.adminEmail || 'admin')],
      );
      await audit(d, String(req.adminEmail || 'admin'), 'AI_TRADER_STRATEGY_PUBLISHED', null, { strategyKey: key, version });
      return res.status(201).json({ success: true, strategy: { id, key, version, title, enabled: false, isActive: true } });
    } catch (error: any) {
      console.error('[Axi AI Trader] publish strategy failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Strategy version could not be published.' });
    }
  });

  app.post('/api/admin/ai-trader/strategies/:key/enabled', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const key = String(req.params.key || '').trim();
    if (!AI_TRADER_STRATEGY_SEEDS.some((s) => s.key === key)) {
      return res.status(400).json({ success: false, error: 'Unknown strategy.' });
    }
    const enabled = req.body?.enabled === true;
    try {
      await ensureSchema(d);
      const updated = await d.query(
        'UPDATE ai_bot_strategies SET enabled=$2 WHERE strategy_key=$1 AND is_active=TRUE RETURNING id, version',
        [key, enabled],
      );
      if (!updated.rows.length) return res.status(404).json({ success: false, error: 'No active strategy version found.' });
      await audit(d, String(req.adminEmail || 'admin'), enabled ? 'AI_TRADER_STRATEGY_ENABLED' : 'AI_TRADER_STRATEGY_DISABLED', null, { strategyKey: key, version: updated.rows[0].version });
      return res.json({ success: true, key, enabled, version: updated.rows[0].version });
    } catch (error: any) {
      console.error('[Axi AI Trader] toggle strategy failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Strategy could not be updated.' });
    }
  });

  // -- Admin: risk profiles --------------------------------------------------
  app.get('/api/admin/ai-trader/risk-profile', requireAdmin, async (_req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      await ensureSchema(d);
      const [globalProfile, userRows] = await Promise.all([
        loadRiskProfile(d, 'global'),
        d.query("SELECT * FROM ai_bot_risk_profiles WHERE scope='user' ORDER BY updated_at DESC LIMIT 200"),
      ]);
      return res.json({
        success: true,
        global: globalProfile || { ...AI_TRADER_DEFAULT_RISK },
        hardLimits: AI_TRADER_HARD_LIMITS,
        defaults: AI_TRADER_DEFAULT_RISK,
        userOverrides: userRows.rows.map((r: any) => ({ userId: r.user_id, profile: shapeRiskRow(r), updatedBy: r.updated_by || '' })),
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] admin risk failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Risk profiles could not be loaded.' });
    }
  });

  async function putRiskProfile(req: any, res: any, scope: 'global' | 'user', userId?: string) {
    const d = getPool();
    if (!d) return unavailable(res);
    const base = (await loadRiskProfile(d, scope, userId).catch(() => null))
      || (scope === 'user' ? (await loadRiskProfile(d, 'global').catch(() => null)) : null)
      || { ...AI_TRADER_DEFAULT_RISK };
    const validation = validateRiskProfile((req.body || {}) as Record<string, unknown>, base);
    if (validation.ok === false) return res.status(400).json({ success: false, error: validation.error });
    const p = validation.profile;
    try {
      await ensureSchema(d);
      if (scope === 'global') {
        await d.query(
          `INSERT INTO ai_bot_risk_profiles(id, scope, risk_per_trade_pct, max_daily_loss_pct, max_drawdown_pct, max_open_positions, updated_by)
           VALUES('global','global',$1,$2,$3,$4,$5)
           ON CONFLICT(id) DO UPDATE SET risk_per_trade_pct=EXCLUDED.risk_per_trade_pct, max_daily_loss_pct=EXCLUDED.max_daily_loss_pct,
             max_drawdown_pct=EXCLUDED.max_drawdown_pct, max_open_positions=EXCLUDED.max_open_positions, updated_by=EXCLUDED.updated_by, updated_at=NOW()`,
          [p.riskPerTradePct, p.maxDailyLossPct, p.maxDrawdownPct, p.maxOpenPositions, String(req.adminEmail || 'admin')],
        );
      } else {
        await d.query(
          `INSERT INTO ai_bot_risk_profiles(id, scope, user_id, risk_per_trade_pct, max_daily_loss_pct, max_drawdown_pct, max_open_positions, updated_by)
           VALUES($1,'user',$2,$3,$4,$5,$6,$7)
           ON CONFLICT(user_id) WHERE scope='user' DO UPDATE SET risk_per_trade_pct=EXCLUDED.risk_per_trade_pct, max_daily_loss_pct=EXCLUDED.max_daily_loss_pct,
             max_drawdown_pct=EXCLUDED.max_drawdown_pct, max_open_positions=EXCLUDED.max_open_positions, updated_by=EXCLUDED.updated_by, updated_at=NOW()`,
          [`user:${userId}`, userId, p.riskPerTradePct, p.maxDailyLossPct, p.maxDrawdownPct, p.maxOpenPositions, String(req.adminEmail || 'admin')],
        );
      }
      await audit(d, String(req.adminEmail || 'admin'), scope === 'global' ? 'AI_TRADER_RISK_GLOBAL_UPDATED' : 'AI_TRADER_RISK_USER_UPDATED', scope === 'user' ? userId! : null, { profile: p });
      return res.json({ success: true, profile: p, hardLimits: AI_TRADER_HARD_LIMITS });
    } catch (error: any) {
      console.error('[Axi AI Trader] risk update failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Risk profile could not be saved.' });
    }
  }

  app.put('/api/admin/ai-trader/risk-profile/global', requireAdmin, (req: any, res) => putRiskProfile(req, res, 'global'));
  app.put('/api/admin/ai-trader/risk-profile/user/:userId', requireAdmin, (req: any, res) => putRiskProfile(req, res, 'user', String(req.params.userId)));

  // -- Admin: audit log --------------------------------------------------------
  app.get('/api/admin/ai-trader/audit-log', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const limit = Math.min(200, Math.max(1, Number(req.query?.limit) || 50));
    try {
      await ensureSchema(d);
      const { rows } = await d.query('SELECT * FROM ai_bot_audit_logs ORDER BY created_at DESC LIMIT $1', [limit]);
      return res.json({ success: true, entries: rows });
    } catch (error: any) {
      console.error('[Axi AI Trader] audit log failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Audit log could not be loaded.' });
    }
  });

  // -- Signals (Stage 3) -------------------------------------------------------

  async function listSignals(d: Db, req: any): Promise<Array<Record<string, unknown>>> {
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 20));
    const statusFilter = ['approved', 'rejected', 'pending'].includes(String(req.query?.status || ''))
      ? String(req.query.status)
      : null;
    await ensureSchema(d);
    const { rows } = await d.query(
      `SELECT * FROM ai_bot_signals
       WHERE ($2::text IS NULL OR status = $2)
       ORDER BY created_at DESC LIMIT $1`,
      [limit, statusFilter],
    );
    return rows.map(shapeSignalRow);
  }

  app.get('/api/ai-trader/signals', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      const signals = await listSignals(d, req);
      return res.json({ success: true, signals });
    } catch (error: any) {
      console.error('[Axi AI Trader] signals failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Signals could not be loaded.' });
    }
  });

  app.get('/api/admin/ai-trader/signals', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      const signals = await listSignals(d, req);
      return res.json({ success: true, signals });
    } catch (error: any) {
      console.error('[Axi AI Trader] admin signals failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Signals could not be loaded.' });
    }
  });

  app.post('/api/admin/ai-trader/signals/run', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      const summary = await runSignalCycle(String(req.adminEmail || 'admin'));
      return res.json({ success: true, ...summary });
    } catch (error: any) {
      console.error('[Axi AI Trader] manual signal cycle failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Signal cycle could not be run.' });
    }
  });

  // -- Orders (Stage 5) --------------------------------------------------------

  app.get('/api/ai-trader/orders', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 25));
    try {
      await ensureSchema(d);
      const { rows } = await d.query(
        'SELECT * FROM ai_bot_orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2',
        [userId, limit],
      );
      return res.json({ success: true, orders: rows.map(shapeOrderRow) });
    } catch (error: any) {
      console.error('[Axi AI Trader] customer orders failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Orders could not be loaded.' });
    }
  });

  app.get('/api/admin/ai-trader/orders', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const limit = Math.min(200, Math.max(1, Number(req.query?.limit) || 50));
    const accountId = typeof req.query?.accountId === 'string' && req.query.accountId ? String(req.query.accountId) : null;
    const statusFilter = typeof req.query?.status === 'string' && req.query.status ? String(req.query.status) : null;
    try {
      await ensureSchema(d);
      const { rows } = await d.query(
        `SELECT * FROM ai_bot_orders
         WHERE ($2::text IS NULL OR account_id=$2) AND ($3::text IS NULL OR status=$3)
         ORDER BY created_at DESC LIMIT $1`,
        [limit, accountId, statusFilter],
      );
      return res.json({ success: true, orders: rows.map(shapeOrderRow) });
    } catch (error: any) {
      console.error('[Axi AI Trader] admin orders failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Orders could not be loaded.' });
    }
  });

  app.post('/api/admin/ai-trader/execution/run', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      const summary = await runExecutionCycle(String(req.adminEmail || 'admin'), true);
      return res.json({ success: true, ...summary });
    } catch (error: any) {
      console.error('[Axi AI Trader] execution cycle failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Execution cycle could not be run.' });
    }
  });

  // -- Performance & positions (Stage 8) ---------------------------------------

  app.get('/api/ai-trader/performance', requireAuth, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const userId = String(req.user?.uid || '');
    if (!userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      await ensureSchema(d);
      const [perfRows, positionRows] = await Promise.all([
        d.query(
          "SELECT * FROM ai_bot_performance WHERE user_id=$1 AND day >= CURRENT_DATE - INTERVAL '30 days' ORDER BY day DESC LIMIT 100",
          [userId],
        ),
        d.query(
          "SELECT * FROM ai_bot_positions WHERE user_id=$1 AND status='open' ORDER BY opened_at DESC LIMIT 100",
          [userId],
        ),
      ]);
      return res.json({
        success: true,
        performance: perfRows.rows.map(shapePerformanceRow),
        openPositions: positionRows.rows.map(shapePositionRow),
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] customer performance failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Performance could not be loaded.' });
    }
  });

  app.get('/api/admin/ai-trader/performance', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const limit = Math.min(200, Math.max(1, Number(req.query?.limit) || 50));
    try {
      await ensureSchema(d);
      const { rows } = await d.query(
        'SELECT * FROM ai_bot_performance ORDER BY day DESC, updated_at DESC LIMIT $1',
        [limit],
      );
      return res.json({ success: true, performance: rows.map(shapePerformanceRow) });
    } catch (error: any) {
      console.error('[Axi AI Trader] admin performance failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Performance could not be loaded.' });
    }
  });

  app.post('/api/admin/ai-trader/sync/run', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    try {
      const summary = await runSyncCycle(String(req.adminEmail || 'admin'));
      return res.json({ success: true, ...summary });
    } catch (error: any) {
      console.error('[Axi AI Trader] sync cycle failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Sync cycle could not be run.' });
    }
  });

  // -- Backtest (Stage 10 code-side) --------------------------------------------

  app.post('/api/admin/ai-trader/backtest', requireAdmin, async (req: any, res) => {
    const d = getPool();
    if (!d) return unavailable(res);
    const body = (req.body || {}) as Record<string, unknown>;
    const symbol = normalizeMarketSymbol(String(body.symbol || '').trim()).toUpperCase();
    if (!symbol) return res.status(400).json({ success: false, error: 'A valid symbol is required.' });
    const strategyKey = typeof body.strategyKey === 'string' && body.strategyKey ? String(body.strategyKey) : null;
    if (strategyKey && !AI_TRADER_STRATEGY_SEEDS.some((s) => s.key === strategyKey)) {
      return res.status(400).json({ success: false, error: `Unknown strategy. Allowed: ${AI_TRADER_STRATEGY_SEEDS.map((s) => s.key).join(', ')}.` });
    }
    try {
      await ensureSchema(d);
      const { rows } = strategyKey
        ? await d.query('SELECT strategy_key, version, params FROM ai_bot_strategies WHERE is_active=TRUE AND strategy_key=$1', [strategyKey])
        : await d.query('SELECT strategy_key, version, params FROM ai_bot_strategies WHERE is_active=TRUE ORDER BY strategy_key');
      const strategies = rows.map((r: any) => ({
        key: String(r.strategy_key),
        version: Number(r.version || 1),
        params: parseStrategyParams(r.params),
      }));
      if (!strategies.length) {
        return res.status(400).json({ success: false, error: 'No active strategy version found to backtest.' });
      }

      let samples: Array<{ ts: number; price: number }>;
      if (Array.isArray(body.samples)) {
        if (body.samples.length > 10_000) {
          return res.status(400).json({ success: false, error: 'samples is limited to 10000 points per run.' });
        }
        samples = (body.samples as any[])
          .map((s) => ({ ts: Number(s?.ts), price: Number(s?.price) }))
          .filter((s) => Number.isFinite(s.ts) && Number.isFinite(s.price) && s.price > 0);
        if (samples.length < 2) {
          return res.status(400).json({ success: false, error: 'Supply at least 2 valid samples ({ts, price}) in the request body.' });
        }
      } else {
        samples = sampleStore.samplesFor(symbol, {});
        if (samples.length < 2) {
          return res.status(400).json({
            success: false,
            error: `Only ${samples.length} stored sample(s) are available for ${symbol}. The live sample store keeps a ~45-minute window; supply historical samples in the request body for a meaningful run.`,
          });
        }
      }

      const result: BacktestResult = runBacktest({
        symbol,
        samples,
        strategies,
        minConfidence: typeof body.minConfidence === 'number' ? body.minConfidence : undefined,
        initialBalance: typeof body.initialBalance === 'number' ? body.initialBalance : undefined,
        riskPerTradePct: typeof body.riskPerTradePct === 'number' ? body.riskPerTradePct : undefined,
        costPerTradeR: typeof body.costPerTradeR === 'number' ? body.costPerTradeR : undefined,
      });
      await audit(d, String(req.adminEmail || 'admin'), 'AI_TRADER_BACKTEST_RUN', null, {
        symbol, strategyKey, samplesUsed: result.samplesUsed, trades: result.metrics.trades,
      });
      return res.json({
        success: true,
        backtest: { ...result, trades: result.trades.slice(0, 500), tradesTruncated: result.trades.length > 500 },
      });
    } catch (error: any) {
      console.error('[Axi AI Trader] backtest failed:', error?.message || error);
      return res.status(500).json({ success: false, error: 'Backtest could not be run.' });
    }
  });
}
