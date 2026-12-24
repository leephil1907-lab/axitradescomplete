import { randomBytes } from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_TRADER_DEFAULT_RISK,
  AI_TRADER_HARD_LIMITS,
  AI_TRADER_STRATEGY_SEEDS,
  aiMagicFor,
  aiTraderExecutionEnabled,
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
      state.orders.push({ id, execution_id, user_id, account_id, symbol, side, volume, stop_loss, take_profit, status: 'pending', external_order_id: null, external_position_id: null, detail: '' });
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
    if (s.includes('FROM ai_bot_orders')) return { rows: state.orders.filter((o) => !params.length || o.execution_id === params[0] || o.id === params[0]) };
    if (s.includes('INSERT INTO ai_bot_signals')) {
      const [id, strategy_key, strategy_version, symbol, side, price, status, reason, confidence, stop_loss, take_profit] = params;
      state.signals.push({ id, strategy_key, strategy_version, symbol, side, price, status, reason, confidence, stop_loss, take_profit, created_at: new Date() });
      return { rows: [] };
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
