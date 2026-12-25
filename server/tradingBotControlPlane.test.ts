import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_BOT_CONFIG,
  botKillSwitchActive,
  botLiveExecutionEnabled,
  botPollSeconds,
  botSymbolsOf,
  botWindowClientOrderId,
  clearPriceSamples,
  emaSeries,
  evaluateBotDecision,
  findSwingBracket,
  observePriceSample,
  priceSamplesFor,
  registerTradingBotControlPlane,
  shouldResetBotPeak,
  SWING_ENGINES,
  SWING_PROFILES,
  trailedStopPrice,
  validateBotConfig,
  type BotDecisionContext,
  type TradingBotConfig,
} from './tradingBotControlPlane';
import { normalizeClientOrderId } from './tradeControlPlane';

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
  it('keeps live execution blocked unless the operator explicitly enables it', () => {
    const previous = process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED;
    delete process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED;
    try {
      expect(botLiveExecutionEnabled()).toBe(false);
      expect(evaluateBotDecision(ctx({ config: config({ mode: 'live' }) }))).toMatchObject({
        action: 'skip',
        reason: expect.stringContaining('Live bot execution is disabled'),
      });
    } finally {
      if (previous === undefined) delete process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED;
      else process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED = previous;
    }
    expect(botLiveExecutionEnabled({ TRADING_BOT_LIVE_EXECUTION_ENABLED: 'true' } as NodeJS.ProcessEnv)).toBe(true);
  });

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
    const recent = new Date(NOW.getTime() - 2 * 60000);
    expect(evaluateBotDecision(ctx({ lastBotOpenAt: recent }))).toMatchObject({ action: 'skip' });
    // Same symbol+side already open: no pyramiding.
    expect(evaluateBotDecision(ctx({ openPositions: [{ symbol: 'EURUSD', side: 'BUY' }] }))).toMatchObject({ action: 'skip' });
  });

  it('live mode respects the operator release, account gates and stale quotes; demo mode does not need them', () => {
    const previous = process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED;
    process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED = 'true';
    try {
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
    } finally {
      if (previous === undefined) delete process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED;
      else process.env.TRADING_BOT_LIVE_EXECUTION_ENABLED = previous;
    }
  });
});

describe('swing breakout strategy', () => {
  // Peaks at 104 / 107 / 103, valleys at 95 / 98 — clear wing-2 structure.
  const PRICES = [
    100, 101, 102, 104, 103, 102, 100, 99, 97, 95,
    96, 98, 100, 102, 105, 107, 106, 104, 102, 101,
    99, 98, 99, 100, 101, 102, 103, 102, 101, 100,
  ];
  const series = PRICES.map((price, i) => ({ ts: NOW.getTime() - (PRICES.length - i) * 1000, price }));
  const swingCtx = (overrides: Partial<BotDecisionContext> = {}) => ctx({
    config: config({ strategy: 'swing_breakout', volume: 0.05 }),
    quote: { price: 102, stale: false },
    samples: series,
    ...overrides,
  });

  it('finds the nearest unbroken swing levels and offsets the triggers through them', () => {
    const bracket = findSwingBracket(series, 102);
    expect(bracket.swingHigh).toBe(103);
    expect(bracket.swingLow).toBe(98);
    expect(bracket.buyTrigger).toBeGreaterThan(103);
    expect(bracket.sellTrigger).toBeLessThan(98);
    expect(bracket.buyTrigger!).toBeLessThan(103.1);
    expect(bracket.sellTrigger!).toBeGreaterThan(97.9);
  });

  it('drops the buy trigger once price has broken above every swing high', () => {
    const bracket = findSwingBracket(series, 108);
    expect(bracket.buyTrigger).toBeNull();
    expect(bracket.swingHigh).toBeNull();
    expect(bracket.swingLow).toBe(98);
    expect(bracket.sellTrigger).toBeLessThan(98);
  });

  it('arms a two-sided bracket of pending stops with mandatory SL/TP', () => {
    // Declining/rising base: the midpoint price leaves structure on both sides.
    const decision = evaluateBotDecision(swingCtx());
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') return;
    expect(decision.pendingStops).toHaveLength(2);
    const buy = decision.pendingStops!.find((l) => l.side === 'BUY')!;
    const sell = decision.pendingStops!.find((l) => l.side === 'SELL')!;
    expect(buy.triggerPrice).toBeGreaterThan(102);
    expect(buy.stopLoss).toBeLessThan(buy.triggerPrice);
    expect(buy.takeProfit).toBeGreaterThan(buy.triggerPrice);
    expect(sell.triggerPrice).toBeLessThan(102);
    expect(sell.stopLoss).toBeGreaterThan(sell.triggerPrice);
    expect(sell.takeProfit).toBeLessThan(sell.triggerPrice);
    expect(buy.volume).toBe(0.05);
    expect(decision.reason).toContain('Swing breakout bracket armed');
  });

  it('needs enough observed prices before it can judge structure', () => {
    expect(evaluateBotDecision(swingCtx({ samples: series.slice(0, 3) }))).toMatchObject({ action: 'skip' });
  });

  it('arms only the sell leg when price already broke above the structure', () => {
    const decision = evaluateBotDecision(swingCtx({ quote: { price: 108, stale: false } }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') return;
    expect(decision.pendingStops).toHaveLength(1);
    expect(decision.pendingStops![0].side).toBe('SELL');
  });

  it('does not arm a buy leg while a buy position is already open', () => {
    const decision = evaluateBotDecision(swingCtx({
      config: config({ strategy: 'swing_breakout', volume: 0.05, maxOpenPositions: 3 }),
      openPositions: [{ symbol: 'EURUSD', side: 'BUY' }],
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') return;
    expect(decision.pendingStops).toHaveLength(1);
    expect(decision.pendingStops![0].side).toBe('SELL');
  });

  it('cancels the bracket when position or daily caps are reached', () => {
    const full = evaluateBotDecision(swingCtx({
      config: config({ strategy: 'swing_breakout', maxOpenPositions: 2 }),
      openPositions: [{ symbol: 'BTCUSD', side: 'BUY' }, { symbol: 'BTCUSD', side: 'SELL' }],
    }));
    expect(full).toMatchObject({ action: 'skip', cancelSwingBracket: true });
    const capped = evaluateBotDecision(swingCtx({ botTradesToday: 10 }));
    expect(capped).toMatchObject({ action: 'skip', cancelSwingBracket: true });
  });

  it('is accepted by config validation', () => {
    expect(validateBotConfig({ strategy: 'swing_breakout' })).toMatchObject({ ok: true, config: { strategy: 'swing_breakout' } });
  });

  it('validates swing engine/profile selections', () => {
    expect(validateBotConfig({ strategy: 'swing_breakout', swingEngine: 'c', swingProfile: 'wide_exit' }))
      .toMatchObject({ ok: true, config: { swingEngine: 'C', swingProfile: 'wide_exit' } });
    expect(validateBotConfig({ swingEngine: 'Z' })).toMatchObject({ ok: false });
    expect(validateBotConfig({ swingProfile: 'turbo' })).toMatchObject({ ok: false });
    expect(DEFAULT_BOT_CONFIG.swingEngine).toBe('A');
    expect(DEFAULT_BOT_CONFIG.swingProfile).toBe('classic');
  });

  it('Engine B only arms inside its 01:15–22:15 UTC session window', () => {
    const engineB = (now: Date) => evaluateBotDecision(swingCtx({
      config: config({ strategy: 'swing_breakout', swingEngine: 'B' }),
      now,
    }));
    const night = engineB(new Date('2026-12-23T00:30:00.000Z'));
    expect(night).toMatchObject({ action: 'skip', cancelSwingBracket: true });
    if (night.action === 'skip') expect(night.reason).toContain('session window');
    expect(engineB(new Date('2026-12-23T03:00:00.000Z')).action).toBe('open');
    expect(engineB(new Date('2026-12-23T22:30:00.000Z'))).toMatchObject({ action: 'skip', cancelSwingBracket: true });
  });

  it('profiles scale SL/TP distances off the configured percentages', () => {
    const buyLeg = (swingProfile: TradingBotConfig['swingProfile']) => {
      const decision = evaluateBotDecision(swingCtx({
        config: config({ strategy: 'swing_breakout', swingProfile }),
      }));
      if (decision.action !== 'open') throw new Error('expected armed bracket');
      return decision.pendingStops!.find((l) => l.side === 'BUY')!;
    };
    const fixed = buyLeg('fixed_entry');
    const classic = buyLeg('classic');
    const adaptive = buyLeg('adaptive');
    const wide = buyLeg('wide_exit');
    // Same engine → identical trigger; only the exit distances differ.
    expect(classic.triggerPrice).toBe(fixed.triggerPrice);
    const tpDist = (leg: typeof fixed) => leg.takeProfit - leg.triggerPrice;
    const slDist = (leg: typeof fixed) => leg.triggerPrice - leg.stopLoss;
    expect(tpDist(classic)).toBeGreaterThan(tpDist(fixed));
    expect(tpDist(wide)).toBeGreaterThan(tpDist(adaptive));
    expect(tpDist(adaptive)).toBeGreaterThan(tpDist(classic));
    expect(slDist(classic)).toBeCloseTo(slDist(fixed), 6);
    expect(slDist(adaptive)).toBeLessThan(slDist(fixed) * 0.9);
    expect(slDist(wide)).toBeGreaterThan(slDist(fixed));
    expect(SWING_PROFILES.classic.takeProfitScale).toBe(1.5);
    expect(SWING_PROFILES.wide_exit.takeProfitScale).toBe(2.5);
  });

  it('engines differ in structure sensitivity and entry buffer', () => {
    // Engine C/D need more history than Engine A needs.
    const shortHistory = series.slice(0, 25);
    expect(evaluateBotDecision(swingCtx({
      config: config({ strategy: 'swing_breakout', swingEngine: 'C' }),
      samples: shortHistory,
    }))).toMatchObject({ action: 'skip' });
    expect(evaluateBotDecision(swingCtx({
      config: config({ strategy: 'swing_breakout', swingEngine: 'A' }),
      samples: shortHistory,
    })).action).toBe('open');
    // Engine D offsets its trigger further through the same major level.
    const a = findSwingBracket(series, 102, SWING_ENGINES.A.wing, SWING_ENGINES.A.lookback, SWING_ENGINES.A.bufferMultiplier);
    const d = findSwingBracket(series, 102, SWING_ENGINES.D.wing, SWING_ENGINES.D.lookback, SWING_ENGINES.D.bufferMultiplier);
    expect(d.swingHigh).toBe(a.swingHigh);
    expect(d.buyTrigger!).toBeGreaterThan(a.buyTrigger!);
    expect(SWING_ENGINES.B.sessionWindowUtc).toMatchObject({ startMinutes: 75, endMinutes: 1335 });
  });

  it('names the engine and profile in the armed reason', () => {
    const decision = evaluateBotDecision(swingCtx({
      config: config({ strategy: 'swing_breakout', swingEngine: 'C', swingProfile: 'adaptive' }),
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') return;
    expect(decision.reason).toContain('Engine C');
    expect(decision.reason).toContain('Adaptive');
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

describe('botPollSeconds', () => {
  it('defaults to 30s and clamps into the 15–600s band', () => {
    expect(botPollSeconds({} as NodeJS.ProcessEnv)).toBe(30);
    expect(botPollSeconds({ TRADING_BOT_POLL_SECONDS: '45' } as NodeJS.ProcessEnv)).toBe(45);
    expect(botPollSeconds({ TRADING_BOT_POLL_SECONDS: '5' } as NodeJS.ProcessEnv)).toBe(15);
    expect(botPollSeconds({ TRADING_BOT_POLL_SECONDS: '3600' } as NodeJS.ProcessEnv)).toBe(600);
    expect(botPollSeconds({ TRADING_BOT_POLL_SECONDS: 'junk' } as NodeJS.ProcessEnv)).toBe(30);
  });
});

describe('botSymbolsOf + multi-pair validation', () => {
  it('validates a symbols list: normalized, deduped, primary first', () => {
    const result = validateBotConfig({ symbols: ['eurusd', 'GBPUSD', 'EURUSD', ' xauusd '] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.symbols).toEqual(['EURUSD', 'GBPUSD', 'XAUUSD']);
    expect(result.config.symbol).toBe('EURUSD');
  });

  it('keeps single-symbol saves working as a one-pair watch', () => {
    const result = validateBotConfig({ symbol: 'btcusd' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.symbols).toEqual(['BTCUSD']);
    expect(result.config.symbol).toBe('BTCUSD');
  });

  it('rejects empty and oversized pair selections', () => {
    expect(validateBotConfig({ symbols: [] })).toMatchObject({ ok: false });
    expect(validateBotConfig({ symbols: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCHF', 'USDCAD', 'NZDUSD'] })).toMatchObject({ ok: false });
  });

  it('resolves the pairs a run evaluates (webhook stays primary-only)', () => {
    expect(botSymbolsOf(config({ symbols: ['EURUSD', 'GBPUSD'] }))).toEqual(['EURUSD', 'GBPUSD']);
    expect(botSymbolsOf(config({ strategy: 'webhook', symbols: ['EURUSD', 'GBPUSD'] }))).toEqual(['EURUSD']);
    expect(botSymbolsOf(config({ symbols: [] }))).toEqual(['EURUSD']);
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

describe('validateBotConfig v2 risk fields', () => {
  it('accepts the trend/webhook strategies and risk parameters (including 0 = off)', () => {
    for (const strategy of ['ema_trend', 'donchian', 'webhook']) {
      expect(validateBotConfig({ strategy }).ok).toBe(true);
    }
    const result = validateBotConfig({
      riskPerTradePct: 1.5, maxDailyLossPct: 3, maxDrawdownPct: 15, trailingStopPct: 1.2,
    });
    expect(result).toMatchObject({
      ok: true,
      config: { riskPerTradePct: 1.5, maxDailyLossPct: 3, maxDrawdownPct: 15, trailingStopPct: 1.2 },
    });
    expect(validateBotConfig({ riskPerTradePct: 0, maxDailyLossPct: 0, maxDrawdownPct: 0, trailingStopPct: 0 }).ok).toBe(true);
  });

  it('rejects out-of-range risk parameters', () => {
    expect(validateBotConfig({ riskPerTradePct: 5.01 }).ok).toBe(false);
    expect(validateBotConfig({ riskPerTradePct: -0.1 }).ok).toBe(false);
    expect(validateBotConfig({ maxDailyLossPct: 20.1 }).ok).toBe(false);
    expect(validateBotConfig({ maxDrawdownPct: 50.1 }).ok).toBe(false);
    expect(validateBotConfig({ maxDrawdownPct: -1 }).ok).toBe(false);
    expect(validateBotConfig({ trailingStopPct: 10.1 }).ok).toBe(false);
  });
});

function series(prices: number[], stepMs = 10_000) {
  return prices.map((price, i) => ({ ts: NOW.getTime() - (prices.length - 1 - i) * stepMs, price }));
}

describe('ema_trend strategy', () => {
  it('opens BUY on a fresh upward EMA cross with price above the slow EMA', () => {
    // Gentle decline (fast below slow), then one decisive jump bar so the
    // cross lands on the final sample with ≥ threshold separation.
    const values = [...Array.from({ length: 30 }, (_, i) => 100.3 - i * 0.01), 103.2];
    const fast = emaSeries(values, 12);
    const slow = emaSeries(values, 26);
    const last = values.length - 1;
    // Precondition: the cross happens exactly on the last sample.
    expect(fast[last - 1]).toBeLessThanOrEqual(slow[last - 1]!);
    expect(fast[last]).toBeGreaterThan(slow[last]!);
    const decision = evaluateBotDecision(ctx({
      config: config({ strategy: 'ema_trend' }),
      quote: { price: 103.2, stale: false },
      samples: series(values),
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.side).toBe('BUY');
    expect(decision.reason).toContain('EMA trend');
  });

  it('opens SELL on a fresh downward EMA cross', () => {
    const values = [...Array.from({ length: 30 }, (_, i) => 99.7 + i * 0.01), 96.8];
    const fast = emaSeries(values, 12);
    const slow = emaSeries(values, 26);
    const last = values.length - 1;
    expect(fast[last - 1]).toBeGreaterThanOrEqual(slow[last - 1]!);
    expect(fast[last]).toBeLessThan(slow[last]!);
    const decision = evaluateBotDecision(ctx({
      config: config({ strategy: 'ema_trend' }),
      quote: { price: 96.8, stale: false },
      samples: series(values),
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.side).toBe('SELL');
  });

  it('skips when the EMAs are too close together or history is short', () => {
    const gentle = Array.from({ length: 40 }, (_, i) => 100 + i * 0.01);
    const decision = evaluateBotDecision(ctx({
      config: config({ strategy: 'ema_trend' }),
      quote: { price: gentle[gentle.length - 1], stale: false },
      samples: series(gentle),
    }));
    expect(decision.action).toBe('skip');
    if (decision.action === 'skip') expect(decision.reason).toContain('apart');

    const short = evaluateBotDecision(ctx({
      config: config({ strategy: 'ema_trend' }),
      samples: series(Array(20).fill(100)),
    }));
    expect(short.action).toBe('skip');
  });
});

describe('donchian strategy', () => {
  it('opens on a breakout beyond the prior 20-sample range, skips inside it', () => {
    const prior = Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? 100 : 101));
    const breakout = evaluateBotDecision(ctx({
      config: config({ strategy: 'donchian' }),
      quote: { price: 101.5, stale: false },
      samples: series([...prior, 101.5]),
    }));
    expect(breakout.action).toBe('open');
    if (breakout.action !== 'open') throw new Error('unreachable');
    expect(breakout.side).toBe('BUY');

    const inside = evaluateBotDecision(ctx({
      config: config({ strategy: 'donchian' }),
      quote: { price: 100.5, stale: false },
      samples: series([...prior, 100.5]),
    }));
    expect(inside.action).toBe('skip');
    if (inside.action === 'skip') expect(inside.reason).toContain('inside');

    const breakdown = evaluateBotDecision(ctx({
      config: config({ strategy: 'donchian' }),
      quote: { price: 99.5, stale: false },
      samples: series([...prior, 99.5]),
    }));
    expect(breakdown).toMatchObject({ action: 'open', side: 'SELL' });
  });
});

describe('webhook strategy evaluation', () => {
  it('never self-triggers — entries only arrive via POST /api/bot/webhook', () => {
    const decision = evaluateBotDecision(ctx({ config: config({ strategy: 'webhook' }) }));
    expect(decision.action).toBe('skip');
    if (decision.action === 'skip') expect(decision.reason).toContain('webhook');
  });
});

describe('risk-based sizing', () => {
  const momentumCtx = (over: Partial<BotDecisionContext> = {}) => ctx({
    quote: { price: 1.1, stale: false },
    samples: [
      { ts: NOW.getTime() - 60_000, price: 1.0945 },
      { ts: NOW.getTime() - 30_000, price: 1.097 },
    ],
    ...over,
  });

  it('sizes the trade so % risked matches the stop distance', () => {
    // price 1.1000, SL 0.5% away → distance 0.0055. 1% of 10,000 = 100 risk.
    // 100 / (0.0055 × 100000) = 0.1818… → floored to 0.18 lots.
    const decision = evaluateBotDecision(momentumCtx({
      config: config({ riskPerTradePct: 1 }),
      accountBalance: 10_000,
      contractSize: 100_000,
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.volume).toBeCloseTo(0.18, 10);
    expect(decision.reason).toContain('Risk sizing');
  });

  it('caps the size at the 1 lot bot maximum', () => {
    const decision = evaluateBotDecision(momentumCtx({
      config: config({ riskPerTradePct: 1 }),
      accountBalance: 100_000,
      contractSize: 100_000,
    }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.volume).toBe(1);
    expect(decision.reason).toContain('capped');
  });

  it('fails closed below the minimum lot or without a balance', () => {
    const tiny = evaluateBotDecision(momentumCtx({
      config: config({ riskPerTradePct: 1 }),
      accountBalance: 500,
      contractSize: 100_000,
    }));
    expect(tiny.action).toBe('skip');
    if (tiny.action === 'skip') expect(tiny.reason).toContain('below the 0.01 lot minimum');

    const noBalance = evaluateBotDecision(momentumCtx({
      config: config({ riskPerTradePct: 1 }),
      accountBalance: null,
      contractSize: 100_000,
    }));
    expect(noBalance.action).toBe('skip');
    if (noBalance.action === 'skip') expect(noBalance.reason).toContain('Risk-based sizing unavailable');
  });

  it('keeps fixed-volume mode when risk % is 0', () => {
    const decision = evaluateBotDecision(momentumCtx({ config: config({ volume: 0.05 }) }));
    expect(decision.action).toBe('open');
    if (decision.action !== 'open') throw new Error('unreachable');
    expect(decision.volume).toBe(0.05);
  });
});

describe('daily loss limit and drawdown kill switch', () => {
  const momentumCtx = (over: Partial<BotDecisionContext> = {}) => ctx({
    quote: { price: 1.1, stale: false },
    samples: [
      { ts: NOW.getTime() - 60_000, price: 1.0945 },
      { ts: NOW.getTime() - 30_000, price: 1.097 },
    ],
    ...over,
  });

  it('blocks entries once today’s bot losses hit the limit', () => {
    const blocked = evaluateBotDecision(momentumCtx({
      config: config({ maxDailyLossPct: 2 }),
      accountBalance: 10_000,
      botDailyRealizedPnl: -250,
    }));
    expect(blocked.action).toBe('skip');
    if (blocked.action === 'skip') expect(blocked.reason).toContain('Daily loss limit');

    const ok = evaluateBotDecision(momentumCtx({
      config: config({ maxDailyLossPct: 2 }),
      accountBalance: 10_000,
      botDailyRealizedPnl: -199,
    }));
    expect(ok.action).toBe('open');
  });

  it('drawdown kill switch skips and flags the bot for auto-disable', () => {
    const killed = evaluateBotDecision(momentumCtx({
      config: config({ maxDrawdownPct: 10 }),
      accountBalance: 8_900,
      peakBalance: 10_000,
    }));
    expect(killed.action).toBe('skip');
    if (killed.action === 'skip') {
      expect(killed.disableBot).toBe(true);
      expect(killed.reason).toContain('Drawdown kill switch');
    }

    const alive = evaluateBotDecision(momentumCtx({
      config: config({ maxDrawdownPct: 10 }),
      accountBalance: 9_100,
      peakBalance: 10_000,
    }));
    expect(alive.action).toBe('open');
  });
});

describe('trailedStopPrice', () => {
  it('only ever tightens the stop, in both directions', () => {
    expect(trailedStopPrice('BUY', 100, 110, 2)).toBeCloseTo(107.8, 8);
    expect(trailedStopPrice('BUY', 108, 110, 2)).toBe(108);
    expect(trailedStopPrice('SELL', 100, 90, 2)).toBeCloseTo(91.8, 8);
    expect(trailedStopPrice('SELL', 91, 90, 2)).toBe(91);
  });

  it('leaves the stop untouched when trailing is off or invalid', () => {
    expect(trailedStopPrice('BUY', 100, 110, 0)).toBe(100);
    expect(trailedStopPrice('BUY', null, 110, 2)).toBeNull();
    expect(trailedStopPrice('BUY', 100, 0, 2)).toBe(100);
  });
});

describe('idempotency keys', () => {
  it('bot window keys are stable inside a window and rotate after it', () => {
    const a = botWindowClientOrderId('user-1', 'EURUSD', 'BUY', NOW, 15);
    const b = botWindowClientOrderId('user-1', 'EURUSD', 'BUY', new Date(NOW.getTime() + 5 * 60000), 15);
    const c = botWindowClientOrderId('user-1', 'EURUSD', 'BUY', new Date(NOW.getTime() + 16 * 60000), 15);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(normalizeClientOrderId(a)).toBe(a);
  });

  it('normalizeClientOrderId rejects unusable keys', () => {
    expect(normalizeClientOrderId('bot:user:EURUSD:BUY:123')).toBe('bot:user:EURUSD:BUY:123');
    expect(normalizeClientOrderId('ab')).toBeNull();
    expect(normalizeClientOrderId('has space in it')).toBeNull();
    expect(normalizeClientOrderId(42)).toBeNull();
    expect(normalizeClientOrderId(undefined)).toBeNull();
    expect(normalizeClientOrderId('x'.repeat(80))?.length).toBe(64);
  });
});

describe('webhook handler authentication', () => {
  const savedSecret = process.env.TRADING_BOT_WEBHOOK_SECRET;
  const savedDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (savedSecret === undefined) delete process.env.TRADING_BOT_WEBHOOK_SECRET;
    else process.env.TRADING_BOT_WEBHOOK_SECRET = savedSecret;
    if (savedDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = savedDatabaseUrl;
  });

  function webhookHandler() {
    const posts = new Map<string, any[]>();
    const app = {
      get: (_path: string, ..._h: any[]) => undefined,
      post: (path: string, ...h: any[]) => posts.set(path, h),
    };
    registerTradingBotControlPlane(app as any, () => ({ price: 100, stale: false }));
    return posts.get('/api/bot/webhook')?.[posts.get('/api/bot/webhook')!.length - 1];
  }

  function mockRes() {
    const res: any = {
      statusCode: 200,
      body: undefined,
      set() { return this; },
      status(code: number) { this.statusCode = code; return this; },
      json(payload: unknown) { this.body = payload; return this; },
    };
    return res;
  }

  const req = (headers: Record<string, string> = {}) => ({
    headers,
    ip: '127.0.0.1',
    socket: {},
    body: { email: 'a@b.com', side: 'BUY' },
  });

  it('is disabled (503) when no webhook secret is configured', async () => {
    delete process.env.TRADING_BOT_WEBHOOK_SECRET;
    delete process.env.DATABASE_URL;
    const handler = webhookHandler();
    expect(handler).toBeTruthy();
    const res = mockRes();
    await handler(req({ authorization: 'Bearer anything' }), res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false });
  });

  it('rejects a wrong secret with 401', async () => {
    process.env.TRADING_BOT_WEBHOOK_SECRET = 'test-secret-value';
    delete process.env.DATABASE_URL;
    const handler = webhookHandler();
    const res = mockRes();
    await handler(req({ authorization: 'Bearer wrong-secret-value' }), res);
    expect(res.statusCode).toBe(401);
  });

  it('accepts x-bot-secret and then fails closed without a database', async () => {
    process.env.TRADING_BOT_WEBHOOK_SECRET = 'test-secret-value';
    delete process.env.DATABASE_URL;
    const handler = webhookHandler();
    const res = mockRes();
    await handler(req({ 'x-bot-secret': 'test-secret-value' }), res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false });
  });
});

describe('shouldResetBotPeak', () => {
  const base: TradingBotConfig = { ...DEFAULT_BOT_CONFIG, enabled: false, mode: 'demo' };

  it('resets when a stopped bot is manually (re)started so it cannot instantly re-trip', () => {
    expect(shouldResetBotPeak(base, { ...base, enabled: true })).toBe(true);
  });

  it('resets when the mode changes so demo and live peaks never cross-contaminate', () => {
    expect(shouldResetBotPeak(base, { ...base, mode: 'live' })).toBe(true);
    expect(shouldResetBotPeak({ ...base, mode: 'live', enabled: true }, { ...base, mode: 'demo', enabled: true })).toBe(true);
  });

  it('keeps the peak while settings change without a restart or mode change', () => {
    const running = { ...base, enabled: true };
    expect(shouldResetBotPeak(running, { ...running, volume: 0.2 })).toBe(false);
    expect(shouldResetBotPeak(base, { ...base, volume: 0.2 })).toBe(false);
  });
});
