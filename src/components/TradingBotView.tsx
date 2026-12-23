import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Bot, Clock3, Globe, Play, RefreshCw, ShieldAlert, Square, TrendingUp } from 'lucide-react';
import { authHeaders } from '../utils/authHeaders';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { PostgresUser } from '../hooks/usePostgresData';
import type { ViewType } from '../types';

const authenticatedFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const headers = await authHeaders(init.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {});
  return fetch(input, { ...init, credentials: 'include', headers });
};

async function readJson(response: Response): Promise<any> {
  try { return await response.json(); } catch { return null; }
}

interface BotConfig {
  enabled: boolean;
  mode: 'demo' | 'live';
  strategy: 'momentum' | 'mean_reversion' | 'ema_trend' | 'donchian' | 'webhook';
  symbol: string;
  volume: number;
  leverage: number;
  moveThresholdPct: number;
  stopLossPct: number;
  takeProfitPct: number;
  maxOpenPositions: number;
  maxTradesPerDay: number;
  cooldownMinutes: number;
  riskPerTradePct: number;
  maxDailyLossPct: number;
  maxDrawdownPct: number;
  trailingStopPct: number;
}

interface BotDecisionRow {
  id: string;
  symbol: string;
  action: string;
  side: string | null;
  price: number | null;
  reason: string;
  tradeId: string | null;
  executionStatus: number | null;
  createdAt: string;
}

interface BotStatus {
  enabled: boolean;
  killSwitchActive: boolean;
  liveBlocked: boolean;
  accountFound: boolean;
  openPositions: Array<{ symbol: string; side: string }>;
  openPositionCount: number;
  botTradesToday: number;
  lastBotOpenAt: string | null;
  accountBalance?: number | null;
  peakBalance?: number | null;
  botDailyRealizedPnl?: number | null;
}

interface TradingBotViewProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  setView: (view: ViewType | string) => void;
  user: PostgresUser | null;
}

const LEVERAGE_OPTIONS = [1, 2, 5, 10, 20, 30, 50, 100, 200, 300, 400, 500];

const STRATEGY_HELP: Record<BotConfig['strategy'], string> = {
  momentum: 'Buys/rises and sells/falls: opens a trade when the price has moved at least the threshold % from its price ~20+ seconds ago.',
  mean_reversion: 'Fades extremes: opens a trade against the move when the price is at least the threshold % away from its recent average.',
  ema_trend: 'Trend-following: buys when the fast EMA crosses above the slow EMA with price above the slow EMA (separation at least the threshold %); sells on the opposite cross.',
  donchian: 'Breakout: buys when price breaks above the highest of the last 20 observed prices; sells when it breaks below the lowest.',
  webhook: 'Your own alerts decide: a TradingView-style webhook POST /api/bot/webhook requests BUY or SELL. Your risk limits below still apply before any order is placed.',
};

export default function TradingBotView({ showToast, setView, user }: TradingBotViewProps) {
  const signedIn = Boolean(user?.email);
  const [loading, setLoading] = useState(signedIn);
  const [unavailable, setUnavailable] = useState('');
  const [form, setForm] = useState<BotConfig | null>(null);
  const [status, setStatus] = useState<BotStatus | null>(null);
  const [decisions, setDecisions] = useState<BotDecisionRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [lastRunNote, setLastRunNote] = useState('');

  const load = useCallback(async () => {
    if (!signedIn) return;
    setLoading(true);
    try {
      const response = await authenticatedFetch('/api/bot/config');
      const data = await readJson(response);
      if (!response.ok || !data?.config) {
        setUnavailable(data?.error || 'Trading bot is unavailable right now.');
        setForm(null);
        return;
      }
      setUnavailable('');
      setForm(data.config);
      setStatus(data.status || null);
      setDecisions(Array.isArray(data.decisions) ? data.decisions : []);
    } catch {
      setUnavailable('Trading bot is unavailable right now. No bot trades were placed.');
      setForm(null);
    } finally {
      setLoading(false);
    }
  }, [signedIn]);

  useEffect(() => { void load(); }, [load]);

  const patch = (next: Partial<BotConfig>) => setForm((prev) => (prev ? { ...prev, ...next } : prev));

  const save = async (enabled?: boolean) => {
    if (!form || saving) return;
    setSaving(true);
    try {
      const response = await authenticatedFetch('/api/bot/config', {
        method: 'POST',
        body: JSON.stringify(enabled === undefined ? form : { ...form, enabled }),
      });
      const data = await readJson(response);
      if (!response.ok || !data?.config) {
        showToast(data?.error || 'Bot settings could not be saved.', 'error');
        return;
      }
      setForm(data.config);
      showToast(data.config.enabled ? 'AxiTrades bot started.' : 'Bot settings saved.', 'success');
      await load();
    } catch {
      showToast('Bot settings could not be saved.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const runNow = async () => {
    if (running) return;
    setRunning(true);
    setLastRunNote('');
    try {
      const response = await authenticatedFetch('/api/bot/run', { method: 'POST', body: JSON.stringify({}) });
      const data = await readJson(response);
      if (!response.ok) {
        showToast(data?.error || 'Bot check failed.', 'error');
        return;
      }
      const decision = data.decision;
      const execution = data.execution;
      let note = decision?.reason || 'Bot check complete.';
      if (execution) {
        note += execution.status >= 200 && execution.status < 300
          ? ` Order placed${execution.body?.position?.id ? ` (${execution.body.position.id})` : ''}.`
          : ` Order was not placed: ${execution.body?.error || 'the trading engine rejected it.'}`;
      }
      setLastRunNote(note);
      showToast(note, decision?.action === 'open' && execution?.status < 300 ? 'success' : 'info');
      await load();
    } catch {
      showToast('Bot check failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-[#E3000F]';
  const labelCls = 'mb-1.5 block text-[0.7rem] font-bold uppercase tracking-[0.12em] text-slate-500';

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-5xl">
        <div className="mb-2 flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E3000F] text-white"><Bot className="h-6 w-6" /></span>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 md:text-3xl">AxiTrades Trading Bot</h1>
        </div>
        <p className="max-w-3xl text-sm leading-6 text-slate-600">
          Automated strategies that trade through the same server-side execution path as manual orders in the
          terminal — at live server quotes, with a mandatory stop loss and take profit on every bot trade.
          The bot trades on AxiTrades' internal engine, not through MetaTrader, and automated trading can
          lose money. Start in <strong>demo mode</strong> and watch the decisions log before considering live mode.
        </p>

        {!signedIn ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <Bot className="mx-auto mb-3 h-10 w-10 text-[#E3000F]" />
            <h2 className="text-lg font-black text-slate-900">Sign in to use the trading bot</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
              Your bot configuration, risk limits and decision history belong to your account.
            </p>
            <button type="button" onClick={() => setView('login')} className="mt-5 rounded-lg bg-[#E3000F] px-6 py-3 text-sm font-bold text-white hover:bg-red-700">
              Log in
            </button>
          </div>
        ) : loading ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-bold text-slate-600 shadow-sm">
            Loading your bot settings…
          </div>
        ) : unavailable || !form ? (
          <div className="mt-8 rounded-2xl border border-amber-300 bg-amber-50 p-6 shadow-sm">
            <div className="flex items-center gap-2 font-black text-amber-900"><ShieldAlert className="h-5 w-5" /> Trading bot unavailable</div>
            <p className="mt-2 text-sm leading-6 text-amber-900">{unavailable || 'Trading bot is unavailable right now.'}</p>
            <button type="button" onClick={() => void load()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700">
              <RefreshCw className="h-4 w-4" /> Try again
            </button>
          </div>
        ) : (
          <>
            {status?.killSwitchActive && (
              <div className="mt-6 flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-bold text-red-800">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                Bot execution is currently disabled by the administrator kill switch. Your settings are saved, but no bot orders will be placed until it is switched off.
              </div>
            )}

            <div className="mt-6 grid gap-4 md:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Bot status</p>
                <p className={`mt-1 text-lg font-black ${form.enabled ? 'text-emerald-600' : 'text-slate-800'}`}>{form.enabled ? 'Running' : 'Stopped'}</p>
                <p className="text-xs text-slate-500">{form.mode === 'demo' ? 'Demo (practice balance)' : 'Live (real account balance)'}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Open positions</p>
                <p className="mt-1 text-lg font-black text-slate-800">{status?.openPositionCount ?? 0}</p>
                <p className="truncate text-xs text-slate-500">
                  {(status?.openPositions || []).map((p) => `${p.side} ${p.symbol}`).join(' · ') || 'None in this mode'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Bot trades today</p>
                <p className="mt-1 text-lg font-black text-slate-800">{status?.botTradesToday ?? 0} <span className="text-sm font-bold text-slate-400">/ {form.maxTradesPerDay}</span></p>
                <p className="text-xs text-slate-500">Daily limit you set below</p>
                {status?.botDailyRealizedPnl !== null && status?.botDailyRealizedPnl !== undefined && (
                  <p className={`mt-0.5 text-xs font-bold ${status.botDailyRealizedPnl < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    Bot P&amp;L today: {status.botDailyRealizedPnl >= 0 ? '+' : ''}{status.botDailyRealizedPnl.toFixed(2)}
                  </p>
                )}
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Strategy</p>
                <p className="mt-1 text-lg font-black capitalize text-slate-800">{form.strategy.replace('_', ' ')}</p>
                <p className="text-xs text-slate-500">{form.symbol} · {form.volume} lots</p>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-black uppercase tracking-tight text-slate-900">Bot settings</h2>

              <div className="mt-5 grid gap-5 md:grid-cols-2">
                <div>
                  <span className={labelCls}>Mode</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => patch({ mode: 'demo' })} className={`rounded-lg border px-3 py-2.5 text-sm font-bold ${form.mode === 'demo' ? 'border-[#E3000F] bg-red-50 text-[#E3000F]' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                      Demo (practice)
                    </button>
                    <button type="button" onClick={() => patch({ mode: 'live' })} className={`rounded-lg border px-3 py-2.5 text-sm font-bold ${form.mode === 'live' ? 'border-[#E3000F] bg-red-50 text-[#E3000F]' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                      Live account
                    </button>
                  </div>
                  {form.mode === 'live' && (
                    <p className="mt-2 rounded-lg bg-amber-50 p-2.5 text-xs leading-5 text-amber-900">
                      Live mode trades your real AxiTrades balance through the internal engine. It is only
                      available when trading is enabled on your account{status?.liveBlocked ? ' — it is currently blocked for this account' : ''}.
                    </p>
                  )}
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-strategy">Strategy</label>
                  <select id="bot-strategy" className={inputCls} value={form.strategy} onChange={(e) => patch({ strategy: e.target.value as BotConfig['strategy'] })}>
                    <option value="momentum">Momentum</option>
                    <option value="mean_reversion">Mean reversion</option>
                    <option value="ema_trend">EMA trend</option>
                    <option value="donchian">Donchian breakout</option>
                    <option value="webhook">Webhook (TradingView alerts)</option>
                  </select>
                  <p className="mt-2 text-xs leading-5 text-slate-500">{STRATEGY_HELP[form.strategy]}</p>
                  {form.strategy === 'webhook' && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700">
                      <p className="font-bold text-slate-800">TradingView alert setup</p>
                      <p>Webhook URL: <span className="font-mono">POST /api/bot/webhook</span></p>
                      <p>Header: <span className="font-mono">Authorization: Bearer {'<your bot webhook secret>'}</span></p>
                      <p>Message (JSON): <span className="font-mono">{'{"email":"you@example.com","side":"BUY"}'}</span></p>
                      <p className="mt-1 text-slate-500">The secret is issued by AxiTrades support. Your alert still passes every risk limit below before any order is placed.</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelCls} htmlFor="bot-symbol">Instrument</label>
                  <select id="bot-symbol" className={inputCls} value={form.symbol} onChange={(e) => patch({ symbol: e.target.value })}>
                    {CANONICAL_INSTRUMENTS.map((i) => (
                      <option key={i.id} value={i.symbol}>{i.displaySymbol} — {i.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-volume">Volume (lots, max 1)</label>
                  <input id="bot-volume" type="number" min={0.01} max={1} step={0.01} className={inputCls} value={form.volume} onChange={(e) => patch({ volume: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-leverage">Leverage</label>
                  <select id="bot-leverage" className={inputCls} value={form.leverage} onChange={(e) => patch({ leverage: Number(e.target.value) })}>
                    {LEVERAGE_OPTIONS.map((l) => <option key={l} value={l}>1:{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-threshold">Move threshold (%)</label>
                  <input id="bot-threshold" type="number" min={0.01} max={5} step={0.01} className={inputCls} value={form.moveThresholdPct} onChange={(e) => patch({ moveThresholdPct: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-sl">Stop loss (% of price)</label>
                  <input id="bot-sl" type="number" min={0.05} max={10} step={0.05} className={inputCls} value={form.stopLossPct} onChange={(e) => patch({ stopLossPct: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-tp">Take profit (% of price)</label>
                  <input id="bot-tp" type="number" min={0.05} max={20} step={0.05} className={inputCls} value={form.takeProfitPct} onChange={(e) => patch({ takeProfitPct: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-maxopen">Max open positions</label>
                  <input id="bot-maxopen" type="number" min={1} max={5} step={1} className={inputCls} value={form.maxOpenPositions} onChange={(e) => patch({ maxOpenPositions: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-maxday">Max bot trades / day</label>
                  <input id="bot-maxday" type="number" min={1} max={50} step={1} className={inputCls} value={form.maxTradesPerDay} onChange={(e) => patch({ maxTradesPerDay: Number(e.target.value) })} />
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-cooldown">Cooldown (minutes)</label>
                  <input id="bot-cooldown" type="number" min={0} max={1440} step={5} className={inputCls} value={form.cooldownMinutes} onChange={(e) => patch({ cooldownMinutes: Number(e.target.value) })} />
                </div>
              </div>

              <h3 className="mt-8 text-sm font-black uppercase tracking-tight text-slate-900">Risk manager</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                These limits are checked before every order — the strategy cannot override them.
                Set a field to 0 to switch that protection off.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className={labelCls} htmlFor="bot-riskpct">Risk per trade (%)</label>
                  <input id="bot-riskpct" type="number" min={0} max={5} step={0.1} className={inputCls} value={form.riskPerTradePct ?? 0} onChange={(e) => patch({ riskPerTradePct: Number(e.target.value) })} />
                  <p className="mt-1 text-xs text-slate-500">0 = fixed volume above. Otherwise the lot size is calculated from this % of your balance at risk, using your stop-loss distance (max 1 lot).</p>
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-dailyloss">Max daily loss (%)</label>
                  <input id="bot-dailyloss" type="number" min={0} max={20} step={0.5} className={inputCls} value={form.maxDailyLossPct ?? 0} onChange={(e) => patch({ maxDailyLossPct: Number(e.target.value) })} />
                  <p className="mt-1 text-xs text-slate-500">Stops new bot trades for the day once today's bot losses reach this % of balance. 0 = off.</p>
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-drawdown">Max drawdown (%)</label>
                  <input id="bot-drawdown" type="number" min={0} max={50} step={1} className={inputCls} value={form.maxDrawdownPct ?? 0} onChange={(e) => patch({ maxDrawdownPct: Number(e.target.value) })} />
                  <p className="mt-1 text-xs text-slate-500">Kill switch: automatically stops the bot if your balance falls this % below its peak. 0 = off.</p>
                </div>
                <div>
                  <label className={labelCls} htmlFor="bot-trailing">Trailing stop (%)</label>
                  <input id="bot-trailing" type="number" min={0} max={10} step={0.1} className={inputCls} value={form.trailingStopPct ?? 0} onChange={(e) => patch({ trailingStopPct: Number(e.target.value) })} />
                  <p className="mt-1 text-xs text-slate-500">While the bot runs, it moves your stop loss to stay this % behind price — it only ever tightens, never loosens. 0 = off.</p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {form.enabled ? (
                  <button type="button" disabled={saving} onClick={() => void save(false)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-60">
                    <Square className="h-4 w-4" /> Stop bot
                  </button>
                ) : (
                  <button type="button" disabled={saving} onClick={() => void save(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-5 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60">
                    <Play className="h-4 w-4" /> {saving ? 'Saving…' : 'Start bot'}
                  </button>
                )}
                <button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
                  Save settings
                </button>
                <button type="button" disabled={running} onClick={() => void runNow()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
                  <Activity className="h-4 w-4" /> {running ? 'Checking…' : 'Run one check now'}
                </button>
                <button type="button" onClick={() => setView('dashboard')} className="inline-flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-bold text-[#E3000F] hover:underline">
                  <TrendingUp className="h-4 w-4" /> View positions
                </button>
              </div>

              {lastRunNote && (
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700" role="status">{lastRunNote}</p>
              )}
              <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500">
                <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
                While running, the bot checks your configured instrument on the server clock (about every minute)
                even with this page closed. Stop it any time above — positions already open keep their stop loss
                and take profit and close automatically at those levels. Want your own EA instead? Use MT4/MT5
                <Globe className="mx-1 inline h-3.5 w-3.5" /> from the Platforms menu.
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-black uppercase tracking-tight text-slate-900">Bot strategies</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Whichever strategy you pick, every entry passes the same risk manager above plus a mandatory
                stop loss and take profit. Built-in strategies are judged on observed prices sampled about
                every minute — treat them as starting points, test in demo mode first, and remember automated
                trading can lose money.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-[0.7rem] uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3 font-bold">Strategy</th>
                      <th className="py-2 pr-3 font-bold">Entry</th>
                      <th className="py-2 pr-3 font-bold">Exit</th>
                      <th className="py-2 pr-3 font-bold">Stop loss</th>
                      <th className="py-2 pr-3 font-bold">Take profit</th>
                      <th className="py-2 font-bold">Best for</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">Momentum</td>
                      <td className="py-2.5 pr-3">Price moved at least the threshold % from its ~20s+ reference price</td>
                      <td className="py-2.5 pr-3">Opposite move of the same size, or stop / take profit</td>
                      <td className="py-2.5 pr-3">Your stop % (optional trailing)</td>
                      <td className="py-2.5 pr-3">Your take-profit %</td>
                      <td className="py-2.5">Fast moves</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">Mean reversion</td>
                      <td className="py-2.5 pr-3">Price stretched at least the threshold % from its recent average</td>
                      <td className="py-2.5 pr-3">Price returns within the threshold of the average, or stop / take profit</td>
                      <td className="py-2.5 pr-3">Your stop % (optional trailing)</td>
                      <td className="py-2.5 pr-3">Your take-profit %</td>
                      <td className="py-2.5">Range-bound markets</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">EMA trend</td>
                      <td className="py-2.5 pr-3">Fast EMA crosses above the slow EMA with price above the slow EMA (separation ≥ threshold)</td>
                      <td className="py-2.5 pr-3">Stop / take profit (opposite cross does not force an exit)</td>
                      <td className="py-2.5 pr-3">Your stop % — trailing recommended</td>
                      <td className="py-2.5 pr-3">Your take-profit %</td>
                      <td className="py-2.5">Trending markets</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">Donchian breakout</td>
                      <td className="py-2.5 pr-3">Price breaks above the prior 20-sample high (or below the low)</td>
                      <td className="py-2.5 pr-3">Stop / take profit (same side)</td>
                      <td className="py-2.5 pr-3">Your stop % (optional trailing)</td>
                      <td className="py-2.5 pr-3">Your take-profit %</td>
                      <td className="py-2.5">Strong breakouts</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 font-bold text-slate-900">Webhook (TradingView)</td>
                      <td className="py-2.5 pr-3">Your external alert sends BUY or SELL to /api/bot/webhook</td>
                      <td className="py-2.5 pr-3">Stop / take profit, as configured on your account</td>
                      <td className="py-2.5 pr-3">Your stop % (optional trailing)</td>
                      <td className="py-2.5 pr-3">Your take-profit %</td>
                      <td className="py-2.5">Your own Pine Script logic</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">
                A Supertrend strategy needs historical candle (ATR) data, which the bot does not collect yet,
                so it is not offered. No strategy works in every market — judge yours in the decisions log below.
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-black uppercase tracking-tight text-slate-900">Recent bot decisions</h2>
              {decisions.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No checks yet. Start the bot or press “Run one check now” — every decision (including “no trade” skips) is recorded here with its reason.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {decisions.map((d) => (
                    <li key={d.id} className="py-3">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${d.action === 'open' ? 'bg-emerald-100 text-emerald-800' : d.action === 'trail' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-600'}`}>
                        {d.action === 'open' ? `Opened ${d.side || ''} ${d.symbol}` : d.action === 'trail' ? `Stop trailed · ${d.symbol}` : 'No trade'}
                      </span>
                        {d.price !== null && <span className="font-bold text-slate-800">{d.price}</span>}
                        {d.tradeId && <span className="font-mono text-xs text-slate-500">{d.tradeId}</span>}
                        <span className="ml-auto text-xs text-slate-400">{new Date(d.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{d.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
