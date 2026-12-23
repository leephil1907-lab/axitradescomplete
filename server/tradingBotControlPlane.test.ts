import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_BOT_CONFIG,
  botKillSwitchActive,
  clearPriceSamples,
  evaluateBotDecision,
  observePriceSample,
  priceSamplesFor,
  registerTradingBotControlPlane,
  validateBotConfig,
  type BotDecisionContext,
  type TradingBotConfig,
} from './tradingBotControlPlane';

/**
 * The bot's own logic is pure and unit-tested here (validation, signal
 * evaluation, risk caps). Execution itself goes through placeTradeOrder in
 * tradeControlPlane.ts; the handler tests below prove the fail-closed paths
 * that run without a database.
 */

const NOW = new Date('2026-12-23T12:00:00.000Z');

function config(overrides: Partial<TradingBotConfig> = {}): TradingBotConfig {
  return { ...DEFAULT_BOT_CONFIG, enabled: true, mode: 'demo', ...overrides };
}

function ctx(overrides: Partial<BotDecisionContext> = {}): BotDecisionContext {
  return {
    config: config(),
    quote: { price: 101, stale: false },
    samples: [
      { ts: NOW.getTime() - 60_000, price: 100 },
      { ts: NOW.getTime() - 30_000, price: 100.5 },
    ],
    openPositions: [],
    botTradesToday: 0,
    lastBotOpenAt: null,
    user: { allow_trading: true, risk_status: 'NORMAL' },
    killSwitch: false,
    now: NOW,
    ...overrides,
  };
}

describe('validateBotConfig', () => {
  it('accepts defaults and a full valid config', () => {
    expect(validateBotConfig({})).toMatchObject({ ok: true, config: { ...DEFAULT_BOT_CONFIG, enabled: false } });
    const result = validateBotConfig({
      enabled: true, mode: 'live', strategy: 'mean_reversion', symbol: 'btcusd',
      volume: 0.05, leverage: 50, moveThresholdPct: 0.5, stopLossPct: 1, takeProfitPct: 2,
      maxOpenPositions: 3, maxTradesPerDay: 5, cooldownMinutes: 30,
    });
    expect(result).toMatchObject({ ok: true, config: { enabled: true, mode: 'live', strategy: 'mean_reversion', symbol: 'BTCUSD', volume: 0.05 } });
  });

  it('rejects out-of-range risk parameters instead of clamping them', () => {
    expect(validateBotConfig({ volume: 0 }).ok).toBe(false);
    expect(validateBotConfig({ volume: 5 }).ok).toBe(false); // bot cap is 1 lot
    expect(validateBotConfig({ leverage: 7 }).ok).toBe(false);
    expect(validateBotConfig({ stopLossPct: 0 }).ok).toBe(false); // SL is mandatory
    expect(validateBotConfig({ takeProfitPct: 100 }).ok).toBe(false);
    expect(validateBotConfig({ moveThresholdPct: 0 }).ok).toBe(false);
    expect(validateBotConfig({ maxOpenPositions: 9 }).ok).toBe(false);
    expect(validateBotConfig({ maxTradesPerDay: 0 }).ok).toBe(false);
    expect(validateBotConfig({ cooldownMinutes: -1 }).ok).toBe(false);
    expect(validateBotConfig({ mode: 'paper' }).ok).toBe(false);
    expect(validateBotConfig({ strategy: 'martingale' }).ok).toBe(false);
    expect(validateBotConfig({ symbol: '' }).ok).toBe(false);
  });

  it('merges partial updates over the existing config', () => {
    const existing = config({ mode: 'live', symbol: 'XAUUSD' });
    const result = validateBotConfig({ enabled: false }, existing);
    expect(result).toMatchObject({ ok: true, config: { enabled: false, mode: 'live', symbol: 'XAUUSD' } });
  });
});

describe('evaluateBotDecision', () => {
  it('kill switch and stopped bot never trade', () => {
    expect(evaluateBotDecision(ctx({ killSwitch: true }))).toMatchObject({ action: 'skip' });
    expect(evaluateBotDecision(ctx({ config: config({ enabled: false }) }))).toMatchObject({ action: 'skip' });
  });

  it('momentum: opens BUY on a qualifying rise with mandatory SL/TP', () => {
    const decision = evaluateBotDecision(ctx());
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.side).toBe('BUY');
    expect(decision.price).toBe(101);
    expect(decision.stopLoss).toBeLessThan(101);
    expect(decision.takeProfit).toBeGreaterThan(101);
    expect(decision.stopLoss).toBeCloseTo(101 * (1 - 0.5 / 100), 6);
    expect(decision.takeProfit).toBeCloseTo(101 * (1 + 1 / 100), 6);
  });

  it('momentum: opens SELL on a qualifying fall, mirrored SL/TP', () => {
    const decision = evaluateBotDecision(ctx({ quote: { price: 99, stale: false } }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.side).toBe('SELL');
    expect(decision.stopLoss).toBeGreaterThan(99);
    expect(decision.takeProfit).toBeLessThan(99);
  });

  it('momentum: skips below threshold and without an old-enough reference sample', () => {
    // Reference is the newest sample at least 20s old (100.5 at -30s): 100.55 is +0.05% vs it.
    expect(evaluateBotDecision(ctx({ quote: { price: 100.55, stale: false } }))).toMatchObject({ action: 'skip' });
    const freshOnly = ctx({ samples: [{ ts: NOW.getTime() - 5_000, price: 100 }] });
    const decision = evaluateBotDecision(freshOnly);
    expect(decision.action).toBe('skip');
    if (decision.action === 'skip') expect(decision.reason).toContain('Insufficient price history');
  });

  it('mean reversion: fades deviation from the sample average', () => {
    const samples = [100, 100, 100, 100, 100].map((price, i) => ({ ts: NOW.getTime() - (60 - i * 10) * 1000, price }));
    const decision = evaluateBotDecision(ctx({
      config: config({ strategy: 'mean_reversion', moveThresholdPct: 0.5 }),
      quote: { price: 101, stale: false },
      samples,
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.side).toBe('SELL');

    const tooFew = evaluateBotDecision(ctx({ config: config({ strategy: 'mean_reversion' }), samples: samples.slice(0, 3) }));
    expect(tooFew.action).toBe('skip');
  });

  it('enforces position, daily and cooldown caps after a signal', () => {
    expect(evaluateBotDecision(ctx({ openPositions: [{ symbol: 'EURUSD', side: 'SELL' }] }))).toMatchObject({ action: 'skip' });
    expect(evaluateBotDecision(ctx({ botTradesToday: 10 }))).toMatchObject({ action: 'skip' });
    const recent = new Date(NOW.getTime() - 5 * 60000);
    expect(evaluateBotDecision(ctx({ lastBotOpenAt: recent }))).toMatchObject({ action: 'skip' });
    // Same symbol+side already open: no pyramiding.
    expect(evaluateBotDecision(ctx({ openPositions: [{ symbol: 'EURUSD', side: 'BUY' }] }))).toMatchObject({ action: 'skip' });
  });

  it('live mode respects account gates and stale quotes; demo mode does not need them', () => {
    const live = (over: Partial<BotDecisionContext> = {}) => ctx({ config: config({ mode: 'live' }), ...over });
    expect(evaluateBotDecision(live({ user: { allow_trading: false, risk_status: 'NORMAL' } })).action).toBe('skip');
    expect(evaluateBotDecision(live({ user: { allow_trading: true, risk_status: 'RESTRICTED' } })).action).toBe('skip');
    expect(evaluateBotDecision(live({ quote: { price: 101, stale: true } })).action).toBe('skip');
    expect(evaluateBotDecision(live({ user: null })).action).toBe('skip');
    expect(evaluateBotDecision(live()).action).toBe('open');
    // Demo may trade on the last known price at the weekend (same rule as the terminal).
    expect(evaluateBotDecision(ctx({ quote: { price: 101, stale: true } })).action).toBe('open');
    // No quote at all never trades in either mode.
    expect(evaluateBotDecision(ctx({ quote: undefined })).action).toBe('skip');
    expect(evaluateBotDecision(ctx({ quote: { price: 0 } })).action).toBe('skip');
  });
});

describe('price samples', () => {
  beforeEach(() => clearPriceSamples());

  it('records, windows and copies samples per symbol', () => {
    observePriceSample('eurusd', 1.1, NOW);
    observePriceSample('EURUSD', 1.2, new Date(NOW.getTime() + 1000));
    observePriceSample('BTCUSD', 50000, NOW);
    expect(priceSamplesFor('EURUSD')).toHaveLength(2);
    expect(priceSamplesFor('BTCUSD')).toHaveLength(1);
    // Old samples fall out of the 15-minute window.
    observePriceSample('EURUSD', 1.3, new Date(NOW.getTime() + 16 * 60000));
    expect(priceSamplesFor('EURUSD')).toEqual([{ ts: NOW.getTime() + 16 * 60000, price: 1.3 }]);
  });
});

describe('botKillSwitchActive', () => {
  it('only the exact "true" value stops the bot', () => {
    expect(botKillSwitchActive({ TRADING_BOT_KILL_SWITCH: 'true' } as NodeJS.ProcessEnv)).toBe(true);
    expect(botKillSwitchActive({ TRADING_BOT_KILL_SWITCH: 'false' } as NodeJS.ProcessEnv)).toBe(false);
    expect(botKillSwitchActive({} as NodeJS.ProcessEnv)).toBe(false);
  });
});

describe('bot handlers fail closed without a database', () => {
  const savedDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => { delete process.env.DATABASE_URL; });
  afterEach(() => {
    if (savedDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedDatabaseUrl;
  });

  function collect() {
    const gets = new Map<string, any[]>();
    const posts = new Map<string, any[]>();
    const app = {
      get: (path: string, ...h: any[]) => gets.set(path, h),
      post: (path: string, ...h: any[]) => posts.set(path, h),
    };
    registerTradingBotControlPlane(app as any, () => ({ price: 100, stale: false }));
    const last = (m: Map<string, any[]>, path: string) => m.get(path)?.[m.get(path)!.length - 1];
    return { get: last.bind(null, gets), post: last.bind(null, posts) };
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

  it('GET /api/bot/config returns 503 without DATABASE_URL', async () => {
    const { get } = collect();
    const handler = get('/api/bot/config');
    expect(handler).toBeTruthy();
    const res = mockRes();
    await handler({ user: { uid: 'u1', email: 'a@b.com' } }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false });
  });

  it('POST /api/bot/run returns 503 without DATABASE_URL and places nothing', async () => {
    const { post } = collect();
    const handler = post('/api/bot/run');
    expect(handler).toBeTruthy();
    const res = mockRes();
    await handler({ user: { uid: 'u1', email: 'a@b.com' }, body: {} }, res);
    expect(res.statusCode).toBe(503);
  });
});
