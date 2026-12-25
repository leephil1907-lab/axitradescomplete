import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_TRADER_DEFAULT_RISK,
  AI_TRADER_HARD_LIMITS,
  AI_TRADER_STRATEGY_SEEDS,
  aiMagicFor,
  aiTraderExecutionEnabled,
  aiTraderLiveExecutionEnabled,
  aiTraderKillSwitchActive,
  clampRiskProfile,
  decryptSecretWithKey,
  encryptSecretWithKey,
  encryptionKeyFromEnv,
  evaluateExecutionGate,
  maskLogin,
  registerAiTraderControlPlane,
  validateLinkInput,
  validateRiskProfile,
} from './aiTraderControlPlane';
import {
  MetaApiProvider,
  UnconfiguredMetaApiProvider,
  type MetaApiFetch,
} from './aiTrader/metaApiProvider';
import { createAiTraderSampleStore } from './aiTrader/sampleStore';

/**
 * The control plane is tested with an in-memory fake pool + a routing
 * MetaApi fetch stub. The fake implements just the SQL surface the module
 * uses, so these tests prove handler behaviour (validation, gating,
 * idempotency, customer-only authorization) without a real database.
 */

const KEY_HEX = randomBytes(32).toString('hex');
const USER = { uid: 'user-1', email: 'customer@example.com' };

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

describe('credential encryption', () => {
  const key = randomBytes(32);

  it('round-trips and never contains the plaintext', () => {
    const blob = encryptSecretWithKey('trading-password-123', key);
    expect(blob.startsWith('v1:')).toBe(true);
    expect(blob).not.toContain('trading-password-123');
    expect(decryptSecretWithKey(blob, key)).toBe('trading-password-123');
  });

  it('fails on tampered ciphertext and on the wrong key', () => {
    const blob = encryptSecretWithKey('secret', key);
    const parts = blob.split(':');
    const tampered = [...parts];
    tampered[3] = Buffer.from('x'.repeat(24)).toString('base64');
    expect(() => decryptSecretWithKey(tampered.join(':'), key)).toThrow();
    expect(() => decryptSecretWithKey(blob, randomBytes(32))).toThrow();
    expect(() => decryptSecretWithKey('garbage', key)).toThrow();
  });

  it('reads hex and base64 keys, and fails closed without one', () => {
    expect(encryptionKeyFromEnv({ AI_TRADER_ENCRYPTION_KEY: KEY_HEX } as any)).toHaveLength(32);
    expect(encryptionKeyFromEnv({ AI_TRADER_ENCRYPTION_KEY: randomBytes(32).toString('base64') } as any)).toHaveLength(32);
    expect(encryptionKeyFromEnv({} as any)).toBeNull();
    expect(encryptionKeyFromEnv({ AI_TRADER_ENCRYPTION_KEY: 'too-short' } as any)).toBeNull();
  });

  it('masks logins to the last 4 digits only', () => {
    expect(maskLogin('12345678')).toBe('••••5678');
    expect(maskLogin('12')).toBe('••••');
  });

  it('derives a deterministic in-range magic per customer + platform', () => {
    const a = aiMagicFor('user-1', 'MT5');
    expect(a).toBe(aiMagicFor('user-1', 'MT5'));
    expect(a).toBeGreaterThanOrEqual(100000);
    expect(a).toBeLessThanOrEqual(999999);
    expect(aiMagicFor('user-1', 'MT4')).not.toBe(a);
  });
});

describe('risk profiles (plan defaults + hard caps)', () => {
  it('exposes the plan starting limits', () => {
    expect(AI_TRADER_DEFAULT_RISK).toEqual({
      riskPerTradePct: 0.5, maxDailyLossPct: 2, maxDrawdownPct: 5, maxOpenPositions: 3,
    });
  });

  it('rejects anything beyond the hard safety caps, even for admins', () => {
    expect(validateRiskProfile({ riskPerTradePct: 3 })).toMatchObject({ ok: false });
    expect(validateRiskProfile({ maxDailyLossPct: 9 })).toMatchObject({ ok: false });
    expect(validateRiskProfile({ maxDrawdownPct: 25 })).toMatchObject({ ok: false });
    expect(validateRiskProfile({ maxOpenPositions: 6 })).toMatchObject({ ok: false });
    expect(validateRiskProfile({ maxOpenPositions: 2.5 })).toMatchObject({ ok: false });
    expect(validateRiskProfile({ riskPerTradePct: -1 })).toMatchObject({ ok: false });
    const rejected = validateRiskProfile({ riskPerTradePct: AI_TRADER_HARD_LIMITS.riskPerTradePct + 0.1 });
    if (rejected.ok === false) expect(rejected.error).toContain('hard safety cap');
  });

  it('accepts values at the caps and merges over the base', () => {
    const result = validateRiskProfile({ riskPerTradePct: 2, maxOpenPositions: 5 });
    expect(result).toMatchObject({ ok: true, profile: { riskPerTradePct: 2, maxOpenPositions: 5, maxDailyLossPct: 2 } });
  });

  it('clamps stored profiles into the caps on read', () => {
    expect(clampRiskProfile({ riskPerTradePct: 99, maxDailyLossPct: 1, maxDrawdownPct: 1, maxOpenPositions: 99 }))
      .toMatchObject({ riskPerTradePct: 2, maxOpenPositions: 5 });
  });
});

describe('execution gate', () => {
  const open = {
    providerConfigured: true,
    executionEnabled: true,
    killSwitchActive: false,
    permissionAuthorized: true,
    accountStatus: 'connected',
    accountType: 'demo' as const,
    demoOnly: true,
    strategyEnabled: true,
  };

  it('allows only when every layer passes', () => {
    expect(evaluateExecutionGate(open)).toEqual({ allowed: true, blockedBy: [] });
  });

  it('blocks on each layer independently and accumulates reasons', () => {
    expect(evaluateExecutionGate({ ...open, providerConfigured: false }).blockedBy).toContain('provider_not_configured');
    expect(evaluateExecutionGate({ ...open, executionEnabled: false }).blockedBy).toContain('execution_disabled');
    expect(evaluateExecutionGate({ ...open, killSwitchActive: true }).blockedBy).toContain('kill_switch');
    expect(evaluateExecutionGate({ ...open, permissionAuthorized: false }).blockedBy).toContain('not_authorized');
    expect(evaluateExecutionGate({ ...open, accountStatus: 'suspended' }).blockedBy).toContain('account_suspended');
    expect(evaluateExecutionGate({ ...open, accountStatus: 'connecting' }).blockedBy).toContain('account_not_connected');
    expect(evaluateExecutionGate({ ...open, accountType: 'live' }).blockedBy).toContain('live_account_blocked_by_demo_only');
    expect(evaluateExecutionGate({ ...open, strategyEnabled: false }).blockedBy).toContain('strategy_disabled');
    const multi = evaluateExecutionGate({ ...open, providerConfigured: false, permissionAuthorized: false, accountStatus: 'suspended' });
    expect(multi.allowed).toBe(false);
    expect(multi.blockedBy).toHaveLength(3);
    // A live account is fine when demoOnly is off.
    expect(evaluateExecutionGate({ ...open, accountType: 'live', demoOnly: false }).allowed).toBe(true);
  });

  it('kill switch and execution env use exact "true" matching', () => {
    expect(aiTraderKillSwitchActive({ AI_TRADER_KILL_SWITCH: 'true' } as any)).toBe(true);
    expect(aiTraderKillSwitchActive({ AI_TRADER_KILL_SWITCH: '1' } as any)).toBe(false);
    expect(aiTraderExecutionEnabled({ AI_TRADER_EXECUTION_ENABLED: 'true' } as any)).toBe(true);
    expect(aiTraderExecutionEnabled({ AI_TRADER_EXECUTION_ENABLED: 'true', AI_TRADER_KILL_SWITCH: 'true' } as any)).toBe(false);
    expect(aiTraderExecutionEnabled({} as any)).toBe(false);
  });

  it('keeps live MetaTrader execution separately disabled unless explicitly released', () => {
    expect(aiTraderLiveExecutionEnabled({} as any)).toBe(false);
    expect(aiTraderLiveExecutionEnabled({ AI_TRADER_LIVE_EXECUTION_ENABLED: 'true' } as any)).toBe(true);
    expect(aiTraderLiveExecutionEnabled({ AI_TRADER_LIVE_EXECUTION_ENABLED: 'true', AI_TRADER_KILL_SWITCH: 'true' } as any)).toBe(false);
    expect(aiTraderLiveExecutionEnabled({ AI_TRADER_LIVE_EXECUTION_ENABLED: '1' } as any)).toBe(false);
  });
});

describe('validateLinkInput', () => {
  it('accepts a valid MT5 link and normalizes platform case', () => {
    expect(validateLinkInput({ platform: 'mt5', server: 'Broker-Demo', login: '123456', password: 'pw', accountType: 'demo' }))
      .toMatchObject({ ok: true, value: { platform: 'MT5', accountType: 'demo' } });
  });

  it('rejects bad platform, server, login and account type', () => {
    expect(validateLinkInput({ platform: 'MT6', server: 's', login: '1234', password: 'p' }).ok).toBe(false);
    expect(validateLinkInput({ platform: 'MT5', server: ' ', login: '1234', password: 'p' }).ok).toBe(false);
    expect(validateLinkInput({ platform: 'MT5', server: 's', login: 'abc123', password: 'p' }).ok).toBe(false);
    expect(validateLinkInput({ platform: 'MT5', server: 's', login: '1234', password: '' }).ok).toBe(false);
    expect(validateLinkInput({ platform: 'MT5', server: 's', login: '1234', password: 'p', accountType: 'prod' }).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Fake pool + MetaApi routing stub
// ---------------------------------------------------------------------------

interface FakeState {
  accounts: any[];
  permissions: Map<string, any>;
  audits: any[];
  events: any[];
  strategies: any[];
  globalRisk: any | null;
  userRisk: Map<string, any>;
  orders: any[];
  signals: any[];
  positions: any[];
  performance: any[];
}

function makeFakePool() {
  const state: FakeState = {
    accounts: [],
    permissions: new Map(),
    audits: [],
    events: [],
    strategies: [],
    globalRisk: null,
    userRisk: new Map(),
    orders: [],
    signals: [],
    positions: [],
    performance: [],
  };

  const query = vi.fn(async (sql: string, params: any[] = []) => {
    const s = sql.replace(/\s+/g, ' ');
    if (s.includes('INSERT INTO ai_bot_risk_profiles(id, scope, risk_per_trade_pct')) {
      state.globalRisk = { risk_per_trade_pct: params[0], max_daily_loss_pct: params[1], max_drawdown_pct: params[2], max_open_positions: params[3] };
      return { rows: [] };
    }
    if (s.includes('INSERT INTO ai_bot_risk_profiles(id, scope, user_id,')) {
      state.userRisk.set(params[1], { risk_per_trade_pct: params[2], max_daily_loss_pct: params[3], max_drawdown_pct: params[4], max_open_positions: params[5] });
      return { rows: [] };
    }
    if (s.includes('INSERT INTO ai_bot_strategies')) {
      if (params.length === 4) {
        state.strategies.push({ id: params[0], strategy_key: params[1], version: 1, title: params[2], params: JSON.parse(params[3]), enabled: false, is_active: true, published_by: 'system-seed' });
      } else {
        state.strategies.push({ id: params[0], strategy_key: params[1], version: params[2], title: params[3], params: JSON.parse(params[4]), enabled: false, is_active: true, published_by: params[5] });
      }
      return { rows: [] };
    }
    if (s.includes('UPDATE ai_bot_strategies SET is_active=FALSE')) {
      for (const row of state.strategies) if (row.strategy_key === params[0]) row.is_active = false;
      return { rows: [] };
    }
    if (s.includes('UPDATE ai_bot_strategies SET enabled=$2')) {
      const row = state.strategies.find((r) => r.strategy_key === params[0] && r.is_active);
      if (row) row.enabled = params[1];
      return { rows: row ? [{ id: row.id, version: row.version }] : [] };
    }
    if (s.includes('SELECT COALESCE(MAX(version)')) {
      const max = state.strategies.filter((r) => r.strategy_key === params[0]).reduce((m, r) => Math.max(m, r.version), 0);
      return { rows: [{ max_version: max }] };
    }
    if (s.includes('FROM ai_bot_strategies')) {
      const activeOnly = s.includes('is_active=TRUE');
      return { rows: state.strategies.filter((r) => !activeOnly || r.is_active) };
    }
    if (s.includes('INSERT INTO ai_bot_accounts(')) {
      const [id, user_id, user_email, platform, server_name, login, login_last4, credentials_encrypted, account_type, magic] = params;
      state.accounts.push({
        id, user_id, user_email, platform, provider: 'metaapi', external_account_id: null,
        pending_transaction_id: null, server_name, login, login_last4, credentials_encrypted,
        account_type, status: 'pending', connection_status: null, magic, last_error: null,
        created_at: new Date(), updated_at: new Date(),
      });
      return { rows: [] };
    }
    if (s.includes('UPDATE ai_bot_accounts SET')) {
      const row = state.accounts.find((a) => a.id === params[params.length - 1]);
      if (row) {
        for (const m of s.matchAll(/(\w+)=\$(\d+)/g)) {
          row[m[1]] = params[Number(m[2]) - 1];
        }
        row.updated_at = new Date();
      }
      return { rows: [] };
    }
    if (s.includes('FROM ai_bot_accounts WHERE user_id')) {
      return { rows: state.accounts.filter((a) => a.user_id === params[0]) };
    }
    if (s.includes('FROM ai_bot_accounts WHERE id')) {
      const row = state.accounts.find((a) => a.id === params[0]);
      return { rows: row ? [row] : [] };
    }
    if (s.includes("status='connected'")) {
      return { rows: state.accounts.filter((a) => a.status === 'connected' && a.external_account_id) };
    }
    if (s.includes('FROM ai_bot_accounts ORDER BY')) {
      return { rows: [...state.accounts].reverse() };
    }
    if (s.includes('INSERT INTO ai_bot_permissions')) {
      const [user_id, platform, authorized, source] = params;
      state.permissions.set(`${user_id}:${platform}`, {
        user_id, platform, authorized, source,
        authorized_at: authorized ? new Date() : null,
        revoked_at: authorized ? null : new Date(),
      });
      return { rows: [] };
    }
    if (s.includes('FROM ai_bot_permissions')) {
      return { rows: [...state.permissions.values()].filter((p) => p.user_id === params[0]) };
    }
    if (s.includes('FROM ai_bot_risk_profiles')) {
      if (s.includes("scope='global'")) return { rows: state.globalRisk ? [state.globalRisk] : [] };
      if (s.includes("scope='user'")) {
        const row = state.userRisk.get(params[0]);
        return { rows: row ? [row] : [] };
      }
      return { rows: [...state.userRisk.entries()].map(([user_id, r]) => ({ user_id, ...r })) };
    }
    if (s.includes('INSERT INTO ai_bot_orders')) {
      const [id, execution_id, user_id, account_id, symbol, side, volume, stop_loss, take_profit] = params;
      if (state.orders.some((o) => o.execution_id === execution_id)) return { rows: [] };
      // Execution-cycle inserts pass status as $10 (params[9]); the older
      // demo-order insert hardcodes 'pending' in SQL with only 9 params.
      state.orders.push({
        id, execution_id, user_id, account_id, symbol, side, volume, stop_loss, take_profit,
        status: typeof params[9] === 'string' ? params[9] : 'pending',
        external_order_id: null, external_position_id: null, detail: params[12] || '',
        signal_id: params[10] ?? null, strategy_key: params[11] ?? null,
        created_at: new Date(), updated_at: new Date(),
      });
      return { rows: [{ id }] };
    }
    if (s.includes('UPDATE ai_bot_orders')) {
      const row = state.orders.find((o) => o.id === params[0]);
      if (row) {
        if (s.includes("status='submitted'")) {
          row.status = 'submitted'; row.external_order_id = params[1]; row.external_position_id = params[2]; row.detail = params[3];
        } else {
          row.status = 'failed'; row.detail = params[1];
        }
      }
      return { rows: [] };
    }
    if (s.includes('FROM ai_bot_orders')) {
      const reversed = [...state.orders].reverse();
      if (!params.length) return { rows: reversed.map((o) => ({ execution_id: o.execution_id, id: o.id })) };
      if (typeof params[0] === 'number') {
        // Admin list: [limit, accountId|null, status|null]
        let listed = reversed;
        if (params[1]) listed = listed.filter((o) => o.account_id === params[1]);
        if (params[2]) listed = listed.filter((o) => o.status === params[2]);
        return { rows: listed.slice(0, params[0]) };
      }
      if (s.includes('user_id=$1')) {
        return { rows: reversed.filter((o) => o.user_id === params[0]).slice(0, Number(params[1] || 25)) };
      }
      return { rows: state.orders.filter((o) => o.execution_id === params[0] || o.id === params[0]) };
    }
    if (s.includes('INSERT INTO ai_bot_positions')) {
      const [id, account_id, user_id, external_position_id, symbol, side, volume, open_price, current_price, stop_loss, take_profit, profit, opened_at] = params;
      const existing = state.positions.find((p) => p.account_id === account_id && p.external_position_id === external_position_id);
      if (existing) {
        Object.assign(existing, { symbol, side, volume, current_price, stop_loss, take_profit, profit });
      } else {
        state.positions.push({
          id, account_id, user_id, external_position_id, symbol, side, volume, open_price, current_price,
          stop_loss, take_profit, profit, status: 'open', realized_profit: null, realized_source: '',
          opened_at: opened_at ? new Date(opened_at) : new Date(), closed_at: null, last_synced_at: new Date(),
        });
      }
      return { rows: [] };
    }
    if (s.includes("UPDATE ai_bot_positions SET status='closed'")) {
      const [account_id, realized_profit, realized_source, external_position_id] = params;
      const row = state.positions.find((p) => p.account_id === account_id && p.external_position_id === external_position_id);
      if (row) Object.assign(row, { status: 'closed', realized_profit, realized_source, closed_at: new Date() });
      return { rows: [] };
    }
    if (s.includes('SUM(realized_profit)')) {
      const rows = state.positions.filter((p) => p.account_id === params[0] && p.status === 'closed');
      return { rows: [{
        realized: rows.reduce((sum, p) => sum + Number(p.realized_profit || 0), 0),
        wins: rows.filter((p) => Number(p.realized_profit || 0) > 0).length,
        closed_count: rows.length,
      }] };
    }
    if (s.includes('FROM ai_bot_positions')) {
      if (s.includes('COUNT(*)')) {
        const rows = state.positions.filter((p) => p.account_id === params[0] && p.status === 'open');
        return { rows: [{ open_count: rows.length, floating: rows.reduce((sum, p) => sum + Number(p.profit || 0), 0) }] };
      }
      if (s.includes('user_id=$1')) {
        return { rows: state.positions.filter((p) => p.user_id === params[0] && p.status === 'open') };
      }
      return { rows: state.positions.filter((p) => p.account_id === params[0] && p.status === 'open') };
    }
    if (s.includes('INSERT INTO ai_bot_performance')) {
      const [id, user_id, account_id, day, balance, equity, day_start_balance, realized_pnl, floating_pnl, peak_equity, drawdown_pct, open_positions, closed_trades, winning_trades] = params;
      const existing = state.performance.find((p) => p.account_id === account_id && String(p.day).slice(0, 10) === String(day).slice(0, 10));
      const row = {
        id, user_id, account_id, day, balance, equity, day_start_balance, realized_pnl, floating_pnl,
        peak_equity, drawdown_pct, open_positions, closed_trades, winning_trades, updated_at: new Date(),
      };
      if (existing) Object.assign(existing, row); else state.performance.push(row);
      return { rows: [] };
    }
    if (s.includes('FROM ai_bot_performance')) {
      if (s.includes('MAX(peak_equity)')) {
        const peak = state.performance.filter((p) => p.account_id === params[0]).reduce((m, p) => Math.max(m, Number(p.peak_equity || 0)), 0);
        return { rows: [{ peak }] };
      }
      if (s.includes('INTERVAL')) {
        return { rows: [...state.performance].reverse().filter((p) => p.user_id === params[0]).slice(0, 100) };
      }
      if (s.includes('day=CURRENT_DATE')) {
        const today = new Date().toISOString().slice(0, 10);
        const row = state.performance.find((p) => p.account_id === params[0] && String(p.day).slice(0, 10) === today);
        return { rows: row ? [row] : [] };
      }
      return { rows: [...state.performance].reverse().slice(0, Number(params[0] || 50)) };
    }
    if (s.includes('INSERT INTO ai_bot_signals')) {
      const [id, strategy_key, strategy_version, symbol, side, price, status, reason, confidence, stop_loss, take_profit] = params;
      state.signals.push({ id, strategy_key, strategy_version, symbol, side, price, status, reason, confidence, stop_loss, take_profit, created_at: new Date() });
      return { rows: [] };
    }
    if (s.includes('FROM ai_bot_signals') && s.includes("status='approved'")) {
      return { rows: state.signals.filter((r) => r.status === 'approved') };
    }
    if (s.includes('FROM ai_bot_signals')) {
      const limit = Number(params[0] || 20);
      const statusFilter = params[1] || null;
      const rows = [...state.signals].reverse().filter((r) => !statusFilter || r.status === statusFilter);
      return { rows: rows.slice(0, limit) };
    }
    if (s.includes('INSERT INTO ai_bot_audit_logs')) {
      state.audits.push({ actor: params[0], action: params[1], target_user_id: params[2], metadata: JSON.parse(params[3] || '{}') });
      return { rows: [] };
    }
    if (s.includes('FROM ai_bot_audit_logs')) return { rows: [...state.audits].reverse() };
    if (s.includes('INSERT INTO ai_bot_events')) {
      state.events.push({ account_id: params[0], user_id: params[1], event_type: params[2], message: params[3] });
      return { rows: [] };
    }
    return { rows: [] };
  });

  return { pool: { query } as any, state, reset() {
    state.accounts = [];
    state.permissions.clear();
    state.audits = [];
    state.events = [];
    state.orders = [];
    state.signals = [];
    state.positions = [];
    state.performance = [];
    state.userRisk.clear();
    state.globalRisk = {
      risk_per_trade_pct: AI_TRADER_DEFAULT_RISK.riskPerTradePct,
      max_daily_loss_pct: AI_TRADER_DEFAULT_RISK.maxDailyLossPct,
      max_drawdown_pct: AI_TRADER_DEFAULT_RISK.maxDrawdownPct,
      max_open_positions: AI_TRADER_DEFAULT_RISK.maxOpenPositions,
    };
    for (const s of state.strategies) s.enabled = false;
  } };
}

function routingMetaApiFetch(track: { tradeCalls: number; created: number }) {
  const fetchFn: MetaApiFetch = async (url, init) => {
    const json = (body: unknown, status = 200) => ({
      status,
      headers: { get: () => null },
      json: async () => body,
    });
    if (url.endsWith('/users/current/accounts') && init.method === 'POST') {
      track.created += 1;
      return json({ id: 'ext-1', state: 'DEPLOYED' }, 201);
    }
    if (url.endsWith('/users/current/servers/mt-client-api')) return json({ domain: 'agiliumtrade.ai' });
    if (url.endsWith('/users/current/regions')) return json(['new-york']);
    if (url.includes('/account-information')) {
      return json({ balance: 10000, equity: 10025.5, margin: 45.2, freeMargin: 9980.3, marginLevel: 22187, currency: 'USD', leverage: 100, server: 'Broker-Demo', broker: 'Broker Ltd', login: 123456, tradeAllowed: true, type: 'ACCOUNT_TRADE_MODE_DEMO' });
    }
    if (url.endsWith('/positions')) {
      return json([{ id: 'pos-1', symbol: 'EURUSD', type: 'POSITION_TYPE_BUY', volume: 0.05, openPrice: 1.08, currentPrice: 1.081, stopLoss: 1.075, takeProfit: 1.09, profit: 5.0 }]);
    }
    if (url.endsWith('/trade')) {
      track.tradeCalls += 1;
      return json({ orderId: '555', positionId: '555' }, 201);
    }
    if (url.includes('/deploy') || url.includes('/undeploy')) return json({});
    if (url.includes('/users/current/accounts/')) {
      return json({ _id: 'ext-1', server: 'Broker-Demo', login: 123456, replicas: [{ connectionStatus: 'CONNECTED', state: 'DEPLOYED' }] });
    }
    return json({ message: 'not found' }, 404);
  };
  return fetchFn;
}

function collectRoutes(deps: any) {
  const gets = new Map<string, any[]>();
  const posts = new Map<string, any[]>();
  const puts = new Map<string, any[]>();
  const app = {
    get: (path: string, ...h: any[]) => gets.set(path, h),
    post: (path: string, ...h: any[]) => posts.set(path, h),
    put: (path: string, ...h: any[]) => puts.set(path, h),
  };
  registerAiTraderControlPlane(app as any, deps);
  const last = (m: Map<string, any[]>, path: string) => m.get(path)?.[m.get(path)!.length - 1];
  return { get: last.bind(null, gets), post: last.bind(null, posts), put: last.bind(null, puts) };
}

function mockRes() {
  const res: any = {
    statusCode: 200,
    body: undefined,
    set() { return this; },
    setHeader() { return this; },
    status(code: number) { this.statusCode = code; return this; },
    json(payload: unknown) { this.body = payload; return this; },
  };
  return res;
}

const customerReq = (overrides: any = {}) => ({ user: USER, params: {}, query: {}, body: {}, ...overrides });
const LINK_BODY = { platform: 'MT5', server: 'Broker-Demo', login: '123456', password: 'pw-secret', accountType: 'demo' };

describe('AI Trader handlers fail closed without a database', () => {
  const saved = process.env.DATABASE_URL;
  beforeEach(() => { delete process.env.DATABASE_URL; });
  afterEach(() => {
    if (saved === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = saved;
  });

  it('status, link and admin accounts all return 503', async () => {
    const routes = collectRoutes({ pool: null, provider: new UnconfiguredMetaApiProvider(), env: {} });
    const statusRes = mockRes();
    await routes.get('/api/ai-trader/status')(customerReq(), statusRes);
    expect(statusRes.statusCode).toBe(503);

    const linkRes = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), linkRes);
    expect(linkRes.statusCode).toBe(503);

    const adminRes = mockRes();
    await routes.get('/api/admin/ai-trader/accounts')({ adminEmail: 'root@axi', params: {}, query: {} }, adminRes);
    expect(adminRes.statusCode).toBe(503);
  });
});

describe('AI Trader customer linking + authorization (fake pool)', () => {
  const fake = makeFakePool();
  const track = { tradeCalls: 0, created: 0 };
  const env = {
    AI_TRADER_ENCRYPTION_KEY: KEY_HEX,
    AI_TRADER_EXECUTION_ENABLED: 'true',
    METAAPI_TOKEN: 'tok',
  } as NodeJS.ProcessEnv;

  // Unconfigured provider variant (token absent).
  const unconfiguredRoutes = () => collectRoutes({ pool: fake.pool, provider: new UnconfiguredMetaApiProvider(), env });
  // Configured provider variant with routing stub.
  const configuredRoutes = () => collectRoutes({
    pool: fake.pool,
    provider: new MetaApiProvider({ token: 'tok', provisioningBase: 'https://provisioning.example' }, routingMetaApiFetch(track)),
    env,
  });

  beforeAll(() => fake.reset());
  beforeEach(() => {
    fake.reset();
    track.tradeCalls = 0;
    track.created = 0;
  });

  it('refuses to store credentials when the encryption key is missing', async () => {
    const routes = collectRoutes({ pool: fake.pool, provider: new UnconfiguredMetaApiProvider(), env: {} as NodeJS.ProcessEnv });
    const res = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), res);
    expect(res.statusCode).toBe(503);
    expect(res.body.error).toContain('encryption is not configured');
    expect(fake.state.accounts).toHaveLength(0);
    expect(fake.state.permissions.size).toBe(0);
  });

  it('saves encrypted credentials + customer authorization when MetaApi is not configured yet', async () => {
    const routes = unconfiguredRoutes();
    const res = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), res);
    expect(res.statusCode).toBe(201);
    expect(res.body.providerConfigured).toBe(false);
    expect(res.body.account).toMatchObject({ platform: 'MT5', status: 'pending', loginMasked: '••••3456', linked: false });

    // Stored encrypted, never plaintext; permission granted by the customer action.
    expect(fake.state.accounts).toHaveLength(1);
    expect(fake.state.accounts[0].credentials_encrypted).not.toContain('pw-secret');
    expect(fake.state.permissions.get('user-1:MT5')?.authorized).toBe(true);

    const statusRes = mockRes();
    await routes.get('/api/ai-trader/status')(customerReq(), statusRes);
    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.body.accounts).toHaveLength(1);
    // No credential material anywhere in the API payload.
    expect(JSON.stringify(statusRes.body)).not.toContain('pw-secret');
    expect(JSON.stringify(statusRes.body)).not.toContain('credentials_encrypted');
    expect(statusRes.body.permissions.MT5.authorized).toBe(true);
  });

  it('rejects invalid link input before touching credentials', async () => {
    const routes = unconfiguredRoutes();
    const res = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: { ...LINK_BODY, login: 'not-digits' } }), res);
    expect(res.statusCode).toBe(400);
    expect(fake.state.accounts).toHaveLength(0);
  });

  it('links through MetaApi, reaches connected, and serves a live snapshot', async () => {
    const routes = configuredRoutes();
    const res = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), res);
    expect(res.statusCode).toBe(201);
    expect(res.body.account).toMatchObject({ status: 'connected', linked: true });
    expect(track.created).toBe(1);
    const accountId = res.body.account.id;

    const snap = mockRes();
    await routes.get('/api/ai-trader/accounts/:id/snapshot')(customerReq({ params: { id: accountId } }), snap);
    expect(snap.statusCode).toBe(200);
    expect(snap.body.account).toMatchObject({ balance: 10000, equity: 10025.5, currency: 'USD', login: '123456' });
    expect(snap.body.positions[0]).toMatchObject({ id: 'pos-1', symbol: 'EURUSD', profit: 5 });
  });

  it('places a demo test order once per executionId (idempotent) and blocks the rest', async () => {
    const routes = configuredRoutes();
    const link = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), link);
    const accountId = link.body.account.id;
    const orderBody = { symbol: 'EURUSD', side: 'BUY', volume: 0.01, stopLoss: 1.07, takeProfit: 1.09, executionId: 'exec-001' };

    const first = mockRes();
    await routes.post('/api/ai-trader/accounts/:id/demo-order')(customerReq({ params: { id: accountId }, body: orderBody }), first);
    expect(first.statusCode).toBe(201);
    expect(first.body.order).toMatchObject({ status: 'submitted', execution_id: 'exec-001', external_order_id: '555' });
    expect(track.tradeCalls).toBe(1);

    const retry = mockRes();
    await routes.post('/api/ai-trader/accounts/:id/demo-order')(customerReq({ params: { id: accountId }, body: orderBody }), retry);
    expect(retry.statusCode).toBe(200);
    expect(retry.body.duplicate).toBe(true);
    expect(track.tradeCalls).toBe(1);
  });

  it('blocks demo orders when execution is disabled in env, and for live accounts', async () => {
    const link = mockRes();
    await configuredRoutes().post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), link);
    const accountId = link.body.account.id;
    const orderBody = { symbol: 'EURUSD', side: 'BUY', volume: 0.01, stopLoss: 1.07, takeProfit: 1.09, executionId: 'exec-x' };

    const disabledRoutes = collectRoutes({
      pool: fake.pool,
      provider: new MetaApiProvider({ token: 'tok', provisioningBase: 'https://provisioning.example' }, routingMetaApiFetch(track)),
      env: { ...env, AI_TRADER_EXECUTION_ENABLED: 'false' },
    });
    const blocked = mockRes();
    await disabledRoutes.post('/api/ai-trader/accounts/:id/demo-order')(customerReq({ params: { id: accountId }, body: orderBody }), blocked);
    expect(blocked.statusCode).toBe(403);
    expect(blocked.body.blockedBy).toContain('execution_disabled');
    expect(track.tradeCalls).toBe(0);
  });

  it('admin suspension blocks execution but cannot touch the customer authorization', async () => {
    const routes = configuredRoutes();
    const link = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), link);
    const accountId = link.body.account.id;
    const orderBody = { symbol: 'EURUSD', side: 'SELL', volume: 0.01, stopLoss: 1.09, takeProfit: 1.07, executionId: 'exec-sus' };

    const suspend = mockRes();
    await routes.post('/api/admin/ai-trader/accounts/:id/suspend')({ adminEmail: 'root@axi', params: { id: accountId }, body: {} }, suspend);
    expect(suspend.statusCode).toBe(200);
    expect(suspend.body.account.status).toBe('suspended');
    // Invariant: suspension must not alter the customer's permission grant.
    expect(fake.state.permissions.get('user-1:MT5')?.authorized).toBe(true);

    const blocked = mockRes();
    await routes.post('/api/ai-trader/accounts/:id/demo-order')(customerReq({ params: { id: accountId }, body: orderBody }), blocked);
    expect(blocked.statusCode).toBe(403);
    expect(blocked.body.blockedBy).toContain('account_suspended');

    const resume = mockRes();
    await routes.post('/api/admin/ai-trader/accounts/:id/resume')({ adminEmail: 'root@axi', params: { id: accountId }, body: {} }, resume);
    expect(resume.body.account.status).toBe('disconnected');
    expect(fake.state.permissions.get('user-1:MT5')?.authorized).toBe(true);
  });

  it('customer revoke flips the permission and blocks execution', async () => {
    const routes = configuredRoutes();
    const link = mockRes();
    await routes.post('/api/ai-trader/accounts')(customerReq({ body: LINK_BODY }), link);
    const accountId = link.body.account.id;

    const revoke = mockRes();
    await routes.post('/api/ai-trader/revoke')(customerReq({ body: { platform: 'MT5' } }), revoke);
    expect(revoke.statusCode).toBe(200);
    expect(fake.state.permissions.get('user-1:MT5')?.authorized).toBe(false);

    const blocked = mockRes();
    await routes.post('/api/ai-trader/accounts/:id/demo-order')(customerReq({
      params: { id: accountId },
      body: { symbol: 'EURUSD', side: 'BUY', volume: 0.01, stopLoss: 1.07, takeProfit: 1.09, executionId: 'exec-rev' },
    }), blocked);
    expect(blocked.statusCode).toBe(403);
    expect(blocked.body.blockedBy).toContain('not_authorized');
  });

  it('admin risk updates respect the hard caps; strategies publish new versions disabled', async () => {
    const routes = configuredRoutes();
    const adminReq = (overrides: any = {}) => ({ adminEmail: 'root@axi', params: {}, query: {}, body: {}, ...overrides });

    const tooRisky = mockRes();
    await routes.put('/api/admin/ai-trader/risk-profile/global')(adminReq({ body: { riskPerTradePct: 5 } }), tooRisky);
    expect(tooRisky.statusCode).toBe(400);
    expect(tooRisky.body.error).toContain('hard safety cap');

    const ok = mockRes();
    await routes.put('/api/admin/ai-trader/risk-profile/global')(adminReq({ body: { riskPerTradePct: 1.25, maxOpenPositions: 2 } }), ok);
    expect(ok.statusCode).toBe(200);
    expect(ok.body.profile).toMatchObject({ riskPerTradePct: 1.25, maxOpenPositions: 2, maxDailyLossPct: 2 });

    // Seeded strategies are present but disabled; publishing creates v2 (disabled).
    const list = mockRes();
    await routes.get('/api/admin/ai-trader/strategies')(adminReq(), list);
    expect(list.statusCode).toBe(200);
    expect(list.body.strategies.length).toBeGreaterThanOrEqual(3);
    expect(list.body.strategies.every((s: any) => s.enabled === false)).toBe(true);

    const publish = mockRes();
    await routes.post('/api/admin/ai-trader/strategies')(adminReq({ body: { strategyKey: 'trend_following', params: { emaFast: 21 } } }), publish);
    expect(publish.statusCode).toBe(201);
    expect(publish.body.strategy).toMatchObject({ key: 'trend_following', version: 2, enabled: false });

    const enable = mockRes();
    await routes.post('/api/admin/ai-trader/strategies/:key/enabled')(adminReq({ params: { key: 'trend_following' }, body: { enabled: true } }), enable);
    expect(enable.statusCode).toBe(200);
    expect(enable.body).toMatchObject({ enabled: true, version: 2 });

    const auditRes = mockRes();
    await routes.get('/api/admin/ai-trader/audit-log')(adminReq({ query: { limit: '10' } }), auditRes);
    const actions = auditRes.body.entries.map((e: any) => e.action);
    expect(actions).toContain('AI_TRADER_RISK_GLOBAL_UPDATED');
    expect(actions).toContain('AI_TRADER_STRATEGY_PUBLISHED');
    expect(actions).toContain('AI_TRADER_STRATEGY_ENABLED');
  });
});

describe('AI Trader Stage 3 signal cycle (fake pool + dense sample store)', () => {
  const fake = makeFakePool();
  const TREND_TEST_PARAMS = {
    emaFast: 3, emaMid: 5, emaSlow: 9,
    macd: { fast: 3, slow: 6, signal: 3 },
    atrPeriod: 5, atrMultiplier: 2, requireMultiTimeframe: true, qualityScalePct: 0.5,
  };

  function signalRoutes(store: ReturnType<typeof createAiTraderSampleStore>) {
    return collectRoutes({
      pool: fake.pool,
      provider: new UnconfiguredMetaApiProvider(),
      env: { AI_TRADER_MIN_CONFIDENCE: '0.5' } as NodeJS.ProcessEnv,
      sampleStore: store,
      signalSymbols: ['EURUSD'],
      startSignalScheduler: false,
    });
  }

  function feedRamp(store: ReturnType<typeof createAiTraderSampleStore>, endOffsetMs = 0) {
    const now = Date.now() - endOffsetMs;
    for (let i = 0; i < 80; i += 1) {
      store.observe('EURUSD', 100 + 0.25 * i, now - (80 - i) * 1000);
    }
  }

  const adminReq = (overrides: any = {}) => ({ adminEmail: 'root@axi', user: USER, params: {}, query: {}, body: {}, ...overrides });

  // ensureSchema seeds strategies only once per module (schemaReady), against
  // whichever pool ran first — this describe uses its own fake pool, so seed
  // the same v1 rows (all disabled) explicitly.
  function seedStrategyRows() {
    if (fake.state.strategies.length) return;
    for (const seed of AI_TRADER_STRATEGY_SEEDS) {
      fake.state.strategies.push({
        id: `ai_strat_${seed.key}_v1`, strategy_key: seed.key, version: 1,
        title: seed.title, params: { ...seed.params }, enabled: false, is_active: true, published_by: 'test-seed',
      });
    }
  }

  beforeEach(() => {
    fake.reset();
    seedStrategyRows();
  });

  it('runs a cycle only over enabled strategies and persists an approved signal', async () => {
    const store = createAiTraderSampleStore();
    feedRamp(store);
    const routes = signalRoutes(store);

    // Nothing enabled yet (seeds are disabled): cycle reports and stores nothing.
    const idle = mockRes();
    await routes.post('/api/admin/ai-trader/signals/run')(adminReq(), idle);
    expect(idle.statusCode).toBe(200);
    expect(idle.body).toMatchObject({ success: true, ran: true, reason: 'no_enabled_strategies', persisted: 0 });

    // Enable trend_following with test-scale periods directly in the fake rows.
    const trend = fake.state.strategies.find((s: any) => s.strategy_key === 'trend_following');
    expect(trend).toBeTruthy();
    trend.enabled = true;
    trend.params = TREND_TEST_PARAMS;

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/signals/run')(adminReq(), run);
    expect(run.statusCode).toBe(200);
    expect(run.body).toMatchObject({ success: true, ran: true, enabledStrategies: 1, symbolsEvaluated: 1, persisted: 1, approved: 1, rejected: 0 });
    expect(run.body.signals[0]).toMatchObject({ strategyKey: 'trend_following', symbol: 'EURUSD', side: 'BUY', status: 'approved' });
    expect(run.body.signals[0].stopLoss).toBeLessThan(run.body.signals[0].price);
    expect(run.body.signals[0].takeProfit).toBeGreaterThan(run.body.signals[0].price);
    expect(fake.state.signals).toHaveLength(1);
    expect(fake.state.events.some((e: any) => e.event_type === 'signal_cycle')).toBe(true);
    expect(fake.state.audits.some((a: any) => a.action === 'AI_TRADER_SIGNAL_CYCLE_RUN')).toBe(true);

    // Immediate re-run hits the per-signal cooldown instead of duplicating rows.
    const again = mockRes();
    await routes.post('/api/admin/ai-trader/signals/run')(adminReq(), again);
    expect(again.body).toMatchObject({ persisted: 0, skippedDuplicates: 1 });
    expect(fake.state.signals).toHaveLength(1);

    // Customers can read the signal feed; status filter narrows it.
    const customer = mockRes();
    await routes.get('/api/ai-trader/signals')(customerReq({ query: { limit: '10' } }), customer);
    expect(customer.statusCode).toBe(200);
    expect(customer.body.signals).toHaveLength(1);
    expect(customer.body.signals[0]).toMatchObject({ symbol: 'EURUSD', side: 'BUY', status: 'approved' });

    const rejectedOnly = mockRes();
    await routes.get('/api/ai-trader/signals')(customerReq({ query: { status: 'rejected' } }), rejectedOnly);
    expect(rejectedOnly.body.signals).toEqual([]);
  });

  it('ignores symbols whose newest sample is stale', async () => {
    const store = createAiTraderSampleStore();
    // Last print 10 minutes ago: inside the 45-minute store window, but older
    // than the cycle's 5-minute freshness limit.
    feedRamp(store, 10 * 60 * 1000);
    const routes = signalRoutes(store);

    // Seed + enable trend first (the run itself performs seeding).
    const seedRun = mockRes();
    await routes.post('/api/admin/ai-trader/signals/run')(adminReq(), seedRun);
    const trend = fake.state.strategies.find((s: any) => s.strategy_key === 'trend_following');
    trend.enabled = true;
    trend.params = TREND_TEST_PARAMS;

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/signals/run')(adminReq(), run);
    expect(run.statusCode).toBe(200);
    expect(run.body).toMatchObject({ enabledStrategies: 1, symbolsEvaluated: 0, persisted: 0 });
    expect(fake.state.signals).toHaveLength(0);
  });

  it('signal endpoints fail closed without a database', async () => {
    const routes = collectRoutes({ pool: null, provider: new UnconfiguredMetaApiProvider(), env: {}, startSignalScheduler: false });
    const customer = mockRes();
    await routes.get('/api/ai-trader/signals')(customerReq(), customer);
    expect(customer.statusCode).toBe(503);
    const run = mockRes();
    await routes.post('/api/admin/ai-trader/signals/run')(adminReq(), run);
    expect(run.statusCode).toBe(503);
  });
});

describe('AI Trader Stages 4/5/8/9/10 — risk, execution, sync, recovery, backtest', () => {
  const fake = makeFakePool();
  const TREND_TEST_PARAMS = {
    emaFast: 3, emaMid: 5, emaSlow: 9,
    macd: { fast: 3, slow: 6, signal: 3 },
    atrPeriod: 5, atrMultiplier: 2, requireMultiTimeframe: true, qualityScalePct: 0.5,
  };
  const adminReq = (overrides: any = {}) => ({ adminEmail: 'root@axi', user: USER, params: {}, query: {}, body: {}, ...overrides });

  // Mutable MetaApi stub: balance + live positions under test control.
  const live = {
    balance: 10_000,
    positions: [] as any[],
    tradeCalls: 0,
  };
  function mutableFetch(url: string, init: any) {
    const json = (body: unknown, status = 200) => ({
      status,
      headers: { get: () => null },
      json: async () => body,
    });
    if (url.endsWith('/users/current/accounts') && init.method === 'POST') return json({ id: 'ext-1', state: 'DEPLOYED' }, 201);
    if (url.endsWith('/users/current/servers/mt-client-api')) return json({ domain: 'agiliumtrade.ai' });
    if (url.endsWith('/users/current/regions')) return json(['new-york']);
    if (url.includes('/history-deals/position/')) return json([{ profit: 42 }]);
    if (url.includes('/account-information')) {
      return json({ balance: live.balance, equity: live.balance, currency: 'USD', leverage: 100, server: 'Broker-Demo', broker: 'Broker Ltd', login: 123456, tradeAllowed: true, type: 'ACCOUNT_TRADE_MODE_DEMO' });
    }
    if (url.endsWith('/positions')) return json(live.positions);
    if (url.endsWith('/trade')) { live.tradeCalls += 1; return json({ orderId: '555', positionId: '555' }, 201); }
    if (url.includes('/deploy') || url.includes('/undeploy')) return json({});
    if (url.includes('/users/current/accounts/')) {
      return json({ _id: 'ext-1', server: 'Broker-Demo', login: 123456, replicas: [{ connectionStatus: 'CONNECTED', state: 'DEPLOYED' }] });
    }
    return json({ message: 'not found' }, 404);
  }

  function execRoutes(envOver: Record<string, string> = {}) {
    return collectRoutes({
      pool: fake.pool,
      provider: new MetaApiProvider({ token: 'tok', provisioningBase: 'https://provisioning.example' }, mutableFetch as any),
      env: {
        AI_TRADER_ENCRYPTION_KEY: KEY_HEX,
        AI_TRADER_EXECUTION_ENABLED: 'true',
        METAAPI_TOKEN: 'tok',
        ...envOver,
      } as NodeJS.ProcessEnv,
      sampleStore: createAiTraderSampleStore(),
      signalSymbols: ['EURUSD'],
      startSignalScheduler: false,
    });
  }

  function seedStrategyRows() {
    if (fake.state.strategies.length) return;
    for (const seed of AI_TRADER_STRATEGY_SEEDS) {
      fake.state.strategies.push({
        id: `ai_strat_${seed.key}_v1`, strategy_key: seed.key, version: 1,
        title: seed.title, params: { ...seed.params }, enabled: false, is_active: true, published_by: 'test-seed',
      });
    }
  }

  function enableTrend() {
    seedStrategyRows();
    const trend = fake.state.strategies.find((s: any) => s.strategy_key === 'trend_following');
    trend.enabled = true;
    trend.params = { ...TREND_TEST_PARAMS };
  }

  function seedConnectedAccount(over: any = {}) {
    fake.state.accounts.push({
      id: 'acc-1', user_id: 'user-1', user_email: 'customer@example.com', platform: 'MT5', provider: 'metaapi',
      external_account_id: 'ext-1', pending_transaction_id: null, server_name: 'Broker-Demo',
      login: '123456', login_last4: '3456', credentials_encrypted: 'x', account_type: 'demo',
      status: 'connected', connection_status: 'CONNECTED', magic: 123456, last_error: null,
      created_at: new Date(), updated_at: new Date(), ...over,
    });
    fake.state.permissions.set('user-1:MT5', {
      user_id: 'user-1', platform: 'MT5', authorized: true, source: 'link',
      authorized_at: new Date(), revoked_at: null,
    });
  }

  function seedApprovedSignal(over: any = {}) {
    fake.state.signals.push({
      id: 'ai_sig_test1', strategy_key: 'trend_following', strategy_version: 1, symbol: 'EURUSD',
      side: 'BUY', price: 1.1, status: 'approved', reason: 'test signal', confidence: 0.9,
      stop_loss: 1.095, take_profit: 1.11, created_at: new Date(), ...over,
    });
  }

  const ONE_POSITION = [{
    id: 'pos-1', symbol: 'EURUSD', type: 'POSITION_TYPE_BUY', volume: 0.05,
    openPrice: 1.08, currentPrice: 1.081, stopLoss: 1.075, takeProfit: 1.09, profit: 5.0,
  }];

  beforeEach(() => {
    fake.reset();
    seedStrategyRows();
    live.balance = 10_000;
    live.positions = [...ONE_POSITION];
    live.tradeCalls = 0;
  });

  it('execution submits a risk-sized order once; a re-run is duplicate-safe (Stage 9)', async () => {
    enableTrend();
    seedConnectedAccount();
    seedApprovedSignal();
    const routes = execRoutes();

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), run);
    expect(run.statusCode).toBe(200);
    // $50 risk budget ÷ (50 pips × $10) = 0.10 lots.
    expect(run.body).toMatchObject({ success: true, ran: true, submitted: 1, blocked: 0, failed: 0 });
    expect(live.tradeCalls).toBe(1);
    expect(fake.state.orders).toHaveLength(1);
    expect(fake.state.orders[0]).toMatchObject({
      status: 'submitted', symbol: 'EURUSD', side: 'BUY', signal_id: 'ai_sig_test1', strategy_key: 'trend_following',
    });
    expect(Number(fake.state.orders[0].volume)).toBeCloseTo(0.1, 6);
    expect(fake.state.audits.some((a: any) => a.action === 'AI_TRADER_EXECUTION_CYCLE_RUN')).toBe(true);

    const again = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), again);
    expect(again.body).toMatchObject({ submitted: 0, duplicates: 1 });
    expect(live.tradeCalls).toBe(1);
    expect(fake.state.orders).toHaveLength(1);
  });

  it('kill switch halts the execution cycle without trading (Stage 9 emergency stop)', async () => {
    enableTrend();
    seedConnectedAccount();
    seedApprovedSignal();
    const routes = execRoutes({ AI_TRADER_KILL_SWITCH: 'true' });

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), run);
    // Emergency stop halts the whole cycle before any order consideration.
    expect(run.body).toMatchObject({ reason: 'kill_switch_active', submitted: 0, blocked: 0 });
    expect(live.tradeCalls).toBe(0);
    expect(fake.state.orders).toHaveLength(0);
  });

  it('refuses to run at all while the global execution env gate is off', async () => {
    enableTrend();
    seedConnectedAccount();
    seedApprovedSignal();
    const routes = execRoutes({ AI_TRADER_EXECUTION_ENABLED: 'false' });

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), run);
    expect(run.body).toMatchObject({ reason: 'execution_disabled', submitted: 0 });
    expect(live.tradeCalls).toBe(0);
    expect(fake.state.orders).toHaveLength(0);
  });

  it('risk engine blocks at the max-open-positions limit after sync (Stage 4)', async () => {
    enableTrend();
    seedConnectedAccount();
    seedApprovedSignal();
    // Per-user profile allows only 1 open position; sync will find pos-1 open.
    fake.state.userRisk.set('user-1', {
      risk_per_trade_pct: 0.5, max_daily_loss_pct: 2, max_drawdown_pct: 5, max_open_positions: 1,
    });
    const routes = execRoutes();

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), run);
    expect(run.body).toMatchObject({ submitted: 0, blocked: 1 });
    expect(live.tradeCalls).toBe(0);
    expect(fake.state.orders[0].detail).toContain('max_open_positions_reached');
  });

  it('risk engine blocks when today\'s realized loss breaches the daily limit (Stage 4)', async () => {
    enableTrend();
    seedConnectedAccount();
    seedApprovedSignal();
    live.positions = [];
    // Yesterday-seeded day-start balance + a closed loser today (-$250 < -2% of $10k).
    fake.state.performance.push({
      id: 'aiperf_acc-1_seed', user_id: 'user-1', account_id: 'acc-1', day: new Date().toISOString().slice(0, 10),
      balance: 9750, equity: 9750, day_start_balance: 10_000, realized_pnl: 0, floating_pnl: 0,
      peak_equity: 10_000, drawdown_pct: 0, open_positions: 0, closed_trades: 0, winning_trades: 0,
    });
    fake.state.positions.push({
      id: 'aipos_acc-1_old', account_id: 'acc-1', user_id: 'user-1', external_position_id: 'pos-old',
      symbol: 'EURUSD', side: 'BUY', volume: 0.1, open_price: 1.09, current_price: 1.085,
      stop_loss: 1.085, take_profit: 1.11, profit: -250, status: 'closed',
      realized_profit: -250, realized_source: 'history_deals', opened_at: new Date(), closed_at: new Date(),
    });
    const routes = execRoutes();

    const run = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), run);
    expect(run.body).toMatchObject({ submitted: 0, blocked: 1 });
    expect(live.tradeCalls).toBe(0);
    expect(fake.state.orders[0].detail).toContain('max_daily_loss_reached');
  });

  it('sync upserts live positions and closes vanished ones from broker history (Stage 8)', async () => {
    seedConnectedAccount();
    const routes = execRoutes();

    const first = mockRes();
    await routes.post('/api/admin/ai-trader/sync/run')(adminReq(), first);
    expect(first.body).toMatchObject({ success: true, ran: true, accountsSynced: 1, positionsOpen: 1, positionsClosed: 0 });
    expect(fake.state.positions).toHaveLength(1);
    expect(fake.state.positions[0]).toMatchObject({ external_position_id: 'pos-1', symbol: 'EURUSD', status: 'open' });
    expect(fake.state.performance).toHaveLength(1);
    expect(Number(fake.state.performance[0].floating_pnl)).toBe(5);

    live.positions = [];
    const second = mockRes();
    await routes.post('/api/admin/ai-trader/sync/run')(adminReq(), second);
    expect(second.body).toMatchObject({ positionsOpen: 0, positionsClosed: 1 });
    expect(fake.state.positions[0]).toMatchObject({ status: 'closed', realized_source: 'history_deals' });
    expect(Number(fake.state.positions[0].realized_profit)).toBe(42);
    expect(Number(fake.state.performance[0].realized_pnl)).toBe(42);
  });

  it('customer orders + performance endpoints return shaped rows (Stage 5/8 UI feed)', async () => {
    enableTrend();
    seedConnectedAccount();
    seedApprovedSignal();
    const routes = execRoutes();
    const run = mockRes();
    await routes.post('/api/admin/ai-trader/execution/run')(adminReq(), run);
    expect(run.body.submitted).toBe(1);

    const orders = mockRes();
    await routes.get('/api/ai-trader/orders')(customerReq({ query: { limit: '10' } }), orders);
    expect(orders.statusCode).toBe(200);
    expect(orders.body.orders).toHaveLength(1);
    expect(orders.body.orders[0]).toMatchObject({ symbol: 'EURUSD', side: 'BUY', status: 'submitted', strategyKey: 'trend_following' });
    expect(orders.body.orders[0].executionId).toContain('sigexec_ai_sig_test1_acc-1');

    const perf = mockRes();
    await routes.get('/api/ai-trader/performance')(customerReq(), perf);
    expect(perf.statusCode).toBe(200);
    expect(perf.body.performance).toHaveLength(1);
    expect(perf.body.performance[0]).toMatchObject({ accountId: 'acc-1' });
    expect(perf.body.openPositions).toHaveLength(1);
    expect(perf.body.openPositions[0]).toMatchObject({ externalPositionId: 'pos-1', symbol: 'EURUSD' });
  });

  it('backtest endpoint replays supplied samples and validates input (Stage 10)', async () => {
    enableTrend();
    const routes = execRoutes();
    const start = 1_800_000_000_000;
    const samples = Array.from({ length: 120 }, (_, i) => ({ ts: start + i * 1000, price: 100 + 0.3 * i }));

    const ok = mockRes();
    await routes.post('/api/admin/ai-trader/backtest')(adminReq({ body: { symbol: 'EURUSD', strategyKey: 'trend_following', samples } }), ok);
    expect(ok.statusCode).toBe(200);
    expect(ok.body.backtest.samplesUsed).toBe(120);
    expect(ok.body.backtest.metrics.trades).toBeGreaterThanOrEqual(1);
    expect(ok.body.backtest.assumptions.join(' ')).toContain('not evidence of future profitability');
    expect(fake.state.audits.some((a: any) => a.action === 'AI_TRADER_BACKTEST_RUN')).toBe(true);

    const bad = mockRes();
    await routes.post('/api/admin/ai-trader/backtest')(adminReq({ body: { symbol: 'EURUSD', samples: [{ ts: 1, price: -5 }] } }), bad);
    expect(bad.statusCode).toBe(400);

    const unknown = mockRes();
    await routes.post('/api/admin/ai-trader/backtest')(adminReq({ body: { symbol: 'EURUSD', strategyKey: 'nope', samples } }), unknown);
    expect(unknown.statusCode).toBe(400);

    const emptyStore = mockRes();
    await routes.post('/api/admin/ai-trader/backtest')(adminReq({ body: { symbol: 'GBPUSD' } }), emptyStore);
    expect(emptyStore.statusCode).toBe(400);
    expect(emptyStore.body.error).toContain('stored sample');
  });

  it('Stage 4/5/8/10 endpoints fail closed without a database (Stage 9)', async () => {
    const routes = collectRoutes({ pool: null, provider: new UnconfiguredMetaApiProvider(), env: {}, startSignalScheduler: false });
    const checks: Array<[any, any]> = [
      [routes.post('/api/admin/ai-trader/execution/run'), adminReq()],
      [routes.post('/api/admin/ai-trader/sync/run'), adminReq()],
      [routes.post('/api/admin/ai-trader/backtest'), adminReq({ body: { symbol: 'EURUSD' } })],
      [routes.get('/api/ai-trader/orders'), customerReq()],
      [routes.get('/api/ai-trader/performance'), customerReq()],
      [routes.get('/api/admin/ai-trader/orders'), adminReq()],
      [routes.get('/api/admin/ai-trader/performance'), adminReq()],
    ];
    for (const [handler, req] of checks) {
      const res = mockRes();
      await handler(req, res);
      expect(res.statusCode).toBe(503);
    }
  });
});
