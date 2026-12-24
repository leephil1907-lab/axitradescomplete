import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bot, Clock3, Flame, Globe, Play, RefreshCw, ShieldAlert, Square, TrendingUp } from 'lucide-react';
import { authHeaders } from '../utils/authHeaders';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { PostgresUser } from '../hooks/usePostgresData';
import type { MarketQuote, ViewType } from '../types';
import { marketQuote } from '../lib/market';
import { changeDirection, formatChange, formatPrice } from '../lib/quoteDisplay';
import AssetBrandLogo from './AssetBrandLogo';
import AiTraderPanel from './AiTraderPanel';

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
  strategy: 'momentum' | 'mean_reversion' | 'ema_trend' | 'donchian' | 'swing_breakout' | 'webhook';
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
  swingEngine: 'A' | 'B' | 'C' | 'D';
  swingProfile: 'fixed_entry' | 'classic' | 'adaptive' | 'wide_exit';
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
  lastEvaluatedAt?: string | null;
  pollSeconds?: number;
  feedPrice?: number | null;
  feedStale?: boolean;
}

interface TradingBotViewProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  setView: (view: ViewType | string) => void;
  user: PostgresUser | null;
  /** Live feed quotes for the instrument panel and trending list. */
  quotes?: Record<string, MarketQuote>;
}

const LEVERAGE_OPTIONS = [1, 2, 5, 10, 20, 30, 50, 100, 200, 300, 400, 500];
const CANONICAL_SYMBOLS = new Set(CANONICAL_INSTRUMENTS.map((instrument) => instrument.symbol));

const STRATEGY_HELP: Record<BotConfig['strategy'], string> = {
  momentum: 'Buys/rises and sells/falls: opens a trade when the price has moved at least the threshold % from its price ~20+ seconds ago.',
  mean_reversion: 'Fades extremes: opens a trade against the move when the price is at least the threshold % away from its recent average.',
  ema_trend: 'Trend-following: buys when the fast EMA crosses above the slow EMA with price above the slow EMA (separation at least the threshold %); sells on the opposite cross.',
  donchian: 'Breakout: buys when price breaks above the highest of the last 20 observed prices; sells when it breaks below the lowest.',
  swing_breakout: 'Structure breakout (Scrap-style): arms pending Buy Stop / Sell Stop orders just beyond the nearest unbroken swing highs/lows, each with your stop-loss and take-profit attached. Nothing opens until price trades through a level; stale legs are cancelled automatically.',
  webhook: 'Your own alerts decide: a TradingView-style webhook POST /api/bot/webhook requests BUY or SELL. Your risk limits below still apply before any order is placed.',
};

const SWING_ENGINE_HELP: Record<BotConfig['swingEngine'], string> = {
  A: 'Engine A — short-term structure: fast levels from the most recent prices. Arms most often.',
  B: 'Engine B — session breakout: only arms between 01:15 and 22:15 UTC; orders outside the window are cancelled.',
  C: 'Engine C — medium swing: stronger structure over a longer history (wing-3 swings, 200-sample window).',
  D: 'Engine D — major structure: only major levels, with a wider entry buffer through the level. Rare but significant.',
};

const SWING_PROFILE_HELP: Record<BotConfig['swingProfile'], string> = {
  fixed_entry: 'Fixed Entry: exactly your configured stop-loss and take-profit percentages.',
  classic: 'Classic: your stop loss, take profit stretched 1.5×. The reference EA main-signal profile.',
  adaptive: 'Adaptive: tighter stop (0.8×) and doubled take profit (2×).',
  wide_exit: 'Wide Exit: stop padded 1.25×, take profit stretched 2.5× for trending breakouts.',
};

function fmtUsd(value?: number | null): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

/** Compact relative time for the heartbeat ("last check 12s ago"). */
function timeAgo(ts: number, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

function Sparkline({ data, positive, className = 'h-16' }: { data: number[]; positive: boolean; className?: string }) {
  const points = data.filter((value) => Number.isFinite(value) && value > 0).slice(-48);
  if (points.length < 2) {
    return <p className="py-4 text-center text-xs text-slate-400">Collecting live price samples…</p>;
  }
  const width = 160;
  const height = 44;
  const pad = 3;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const x = (index: number) => pad + (index / (points.length - 1)) * (width - pad * 2);
  const y = (value: number) => height - pad - ((value - min) / range) * (height - pad * 2);
  const coords = points.map((value, index) => `${x(index)},${y(value)}`).join(' ');
  const stroke = positive ? '#059669' : '#DC2626';
  const lastValue = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={`w-full ${className}`} aria-hidden="true">
      <polyline points={`${pad},${height} ${coords} ${width - pad},${height}`} fill={stroke} fillOpacity="0.08" stroke="none" />
      <polyline points={coords} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(points.length - 1)} cy={y(lastValue)} r="2.5" fill={stroke} />
    </svg>
  );
}

export default function TradingBotView({ showToast, setView, user, quotes }: TradingBotViewProps) {
  const signedIn = Boolean(user?.email);
  const [loading, setLoading] = useState(signedIn);
  const [unavailable, setUnavailable] = useState('');
  const [form, setForm] = useState<BotConfig | null>(null);
  const [status, setStatus] = useState<BotStatus | null>(null);
  const [decisions, setDecisions] = useState<BotDecisionRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [lastRunNote, setLastRunNote] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());

  const stampSaved = () => setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

  const load = useCallback(async (showSpinner = true) => {
    if (!signedIn) return;
    if (showSpinner) setLoading(true);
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
      stampSaved();
    } catch {
      setUnavailable('Trading bot is unavailable right now. No bot trades were placed.');
      setForm(null);
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [signedIn]);

  // Silent refresh: the server scheduler keeps evaluating while this page is
  // open, so status and decisions must move on their own. Form edits are
  // never clobbered — only status/decisions update here.
  const refreshStatus = useCallback(async () => {
    if (!signedIn) return;
    try {
      const response = await authenticatedFetch('/api/bot/config');
      const data = await readJson(response);
      if (!response.ok || !data?.config) return;
      setUnavailable('');
      setStatus(data.status || null);
      setDecisions(Array.isArray(data.decisions) ? data.decisions : []);
    } catch {
      // Keep the last good state on a transient failure.
    }
  }, [signedIn]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const timer = setInterval(() => { void refreshStatus(); }, 15000);
    return () => clearInterval(timer);
  }, [signedIn, refreshStatus]);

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
      stampSaved();
      if (enabled === true) {
        showToast(`Bot started — checking ${data.config.symbol} on the server every ~${status?.pollSeconds ?? 30} seconds.`, 'success');
      } else if (enabled === false) {
        showToast('Bot stopped. Open positions keep their stop loss and take profit.', 'success');
      } else {
        showToast(data.config.enabled ? 'Settings saved — the running bot now uses them.' : 'Settings saved. Press Start bot to begin trading.', 'success');
      }
      await load(false);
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
      await load(false);
    } catch {
      showToast('Bot check failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const selectedQuote = form ? marketQuote(quotes ?? {}, form.symbol) : undefined;
  const selectedDirection = changeDirection(selectedQuote);
  const selectedLive = Boolean(selectedQuote && selectedQuote.status === 'live' && !selectedQuote.stale);

  const trending = useMemo(() => {
    if (!quotes) return [];
    return Object.values(quotes)
      .filter((quote) => CANONICAL_SYMBOLS.has(quote.symbol) && Number.isFinite(quote.price) && quote.price > 0 && quote.status !== 'unavailable' && quote.changeAvailable === true && Number.isFinite(quote.change))
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
      .slice(0, 6);
  }, [quotes]);

  const analytics = useMemo(() => ({
    checks: decisions.length,
    opens: decisions.filter((d) => d.action === 'open').length,
    trails: decisions.filter((d) => d.action === 'trail').length,
    skips: decisions.filter((d) => d.action !== 'open' && d.action !== 'trail').length,
  }), [decisions]);

  const latestDecision = decisions[0] ?? null;
  const pollSeconds = status?.pollSeconds ?? 30;
  const lastCheckedRel = status?.lastEvaluatedAt
    ? timeAgo(new Date(status.lastEvaluatedAt).getTime(), nowTick)
    : null;
  const stoppedByDrawdown = Boolean(form && !form.enabled && latestDecision?.reason?.includes('Drawdown kill switch'));
  const belowPeakPct = status?.accountBalance != null && status?.peakBalance != null && status.peakBalance > 0
    ? Math.max(0, ((status.peakBalance - status.accountBalance) / status.peakBalance) * 100)
    : null;
  const dailyProgress = form ? Math.min(100, (status?.botTradesToday ?? 0) / Math.max(1, form.maxTradesPerDay) * 100) : 0;

  const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/15';
  const labelCls = 'mb-1.5 block text-[0.7rem] font-bold uppercase tracking-[0.12em] text-slate-500';
  const cardCls = 'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm';

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-6xl">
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
            {/* Session control bar */}
            <section className="mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 p-5 text-white shadow-sm sm:p-6" aria-label="Bot session controls">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E3000F] sm:flex"><Bot className="h-6 w-6" /></span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-black tracking-tight">Trading session</h2>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-black uppercase tracking-wide ${form.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-slate-300'}`}>
                        <span className={`h-2 w-2 rounded-full ${form.enabled ? 'animate-pulse bg-emerald-400' : 'bg-slate-400'}`} aria-hidden="true" />
                        {form.enabled ? 'Running' : 'Stopped'}
                      </span>
                      <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-200">
                        {form.mode === 'demo' ? 'Demo' : 'Live'}
                      </span>
                      {status && (
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${status.feedStale ? 'bg-amber-500/15 text-amber-200' : status.feedPrice ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-slate-300'}`}>
                          {status.feedPrice ? (status.feedStale ? 'Feed stale — market closed?' : 'Feed live') : 'No feed yet'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-300">
                      {form.symbol} · <span className="capitalize">{form.strategy.replace('_', ' ')}</span>
                      {form.enabled
                        ? ` · checking every ~${pollSeconds}s on the server, even with this page closed${lastCheckedRel ? ` · last check ${lastCheckedRel}` : ''}`
                        : ' · press Start bot to begin automated trading'}
                    </p>
                    {lastSavedAt && <p className="mt-0.5 text-xs text-slate-400">Settings saved {lastSavedAt}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {form.enabled ? (
                    <button type="button" disabled={saving} onClick={() => void save(false)} className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-bold text-slate-900 transition hover:bg-slate-200 disabled:opacity-60">
                      <Square className="h-4 w-4" /> Stop bot
                    </button>
                  ) : (
                    <button type="button" disabled={saving} onClick={() => void save(true)} className="inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-5 py-3 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60">
                      <Play className="h-4 w-4" /> {saving ? 'Saving…' : 'Start bot'}
                    </button>
                  )}
                  <button type="button" disabled={running} onClick={() => void runNow()} className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/5 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10 disabled:opacity-60">
                    <Activity className="h-4 w-4" /> {running ? 'Checking…' : 'Run one check now'}
                  </button>
                  <button type="button" disabled={saving} onClick={() => void save()} className="rounded-lg border border-white/25 bg-white/5 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/10 disabled:opacity-60">
                    Save settings
                  </button>
                </div>
              </div>
              {lastRunNote && (
                <p className="mt-4 rounded-xl bg-white/10 p-3 text-sm leading-6 text-slate-100" role="status">{lastRunNote}</p>
              )}
            </section>

            {status?.killSwitchActive && (
              <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-bold text-red-800">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                Bot execution is currently disabled by the administrator kill switch. Your settings are saved, but no bot orders will be placed until it is switched off.
              </div>
            )}

            {!form.enabled && !status?.killSwitchActive && (
              stoppedByDrawdown ? (
                <div className="mt-4 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm leading-6 text-rose-900">
                  <p className="flex items-start gap-2 font-bold"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" /> Bot stopped automatically by the drawdown guard</p>
                  <p className="mt-1">{latestDecision?.reason}</p>
                  <p className="mt-1">Press <strong>Start bot</strong> to re-enable it — your drawdown peak resets to your current balance when you start, so it will not immediately re-trip.</p>
                </div>
              ) : (
                <p className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-600 shadow-sm">
                  <strong className="text-slate-800">Settings are saved, but the bot is stopped.</strong> Nothing trades until you press <strong>Start bot</strong> above — or use <strong>Run one check now</strong> for a single test check.
                </p>
              )
            )}

            <AiTraderPanel showToast={showToast} />

            {/* KPI cards */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className={cardCls}>
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Bot status</p>
                <p className={`mt-1 text-lg font-black ${form.enabled ? 'text-emerald-600' : 'text-slate-800'}`}>{form.enabled ? 'Running' : 'Stopped'}</p>
                <p className="text-xs text-slate-500">{form.mode === 'demo' ? 'Demo (practice balance)' : 'Live (real account balance)'}</p>
              </div>
              <div className={cardCls}>
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Open positions</p>
                <p className="mt-1 text-lg font-black text-slate-800">{status?.openPositionCount ?? 0}</p>
                <p className="truncate text-xs text-slate-500">
                  {(status?.openPositions || []).map((p) => `${p.side} ${p.symbol}`).join(' · ') || 'None in this mode'}
                </p>
              </div>
              <div className={cardCls}>
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Bot trades today</p>
                <p className="mt-1 text-lg font-black text-slate-800">{status?.botTradesToday ?? 0} <span className="text-sm font-bold text-slate-400">/ {form.maxTradesPerDay}</span></p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                  <div className="h-full rounded-full bg-[#E3000F] transition-all" style={{ width: `${dailyProgress}%` }} />
                </div>
                {status?.botDailyRealizedPnl !== null && status?.botDailyRealizedPnl !== undefined && (
                  <p className={`mt-2 text-xs font-bold ${status.botDailyRealizedPnl < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    Bot P&amp;L today: {status.botDailyRealizedPnl >= 0 ? '+' : ''}{status.botDailyRealizedPnl.toFixed(2)}
                  </p>
                )}
              </div>
              <div className={cardCls}>
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-slate-400">Balance &amp; drawdown guard</p>
                <p className="mt-1 text-lg font-black text-slate-800">{fmtUsd(status?.accountBalance)}</p>
                <p className="text-xs text-slate-500">
                  {form.maxDrawdownPct <= 0
                    ? 'Drawdown guard off'
                    : belowPeakPct !== null
                      ? `Peak ${fmtUsd(status?.peakBalance)} · ${belowPeakPct.toFixed(1)}% below peak (limit ${form.maxDrawdownPct}%)`
                      : `Peak ${fmtUsd(status?.peakBalance)} · limit ${form.maxDrawdownPct}%`}
                </p>
              </div>
            </div>

            <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
              {/* Main column: configuration, strategies, decisions */}
              <div className="space-y-6 lg:col-span-2">
                <div className={cardCls}>
                  <h2 className="text-base font-black uppercase tracking-tight text-slate-900">Bot settings</h2>

                  <div className="mt-5 grid gap-5 md:grid-cols-2">
                    <div>
                      <span className={labelCls}>Mode</span>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => patch({ mode: 'demo' })} className={`rounded-lg border px-3 py-2.5 text-sm font-bold transition ${form.mode === 'demo' ? 'border-[#E3000F] bg-red-50 text-[#E3000F]' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
                          Demo (practice)
                        </button>
                        <button type="button" onClick={() => patch({ mode: 'live' })} className={`rounded-lg border px-3 py-2.5 text-sm font-bold transition ${form.mode === 'live' ? 'border-[#E3000F] bg-red-50 text-[#E3000F]' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>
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
                        <option value="swing_breakout">Swing breakout (Scrap-style)</option>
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
                      {form.strategy === 'swing_breakout' && (
                        <div className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3">
                          <div>
                            <label className={labelCls} htmlFor="bot-swing-engine">Swing engine</label>
                            <select
                              id="bot-swing-engine"
                              className={inputCls}
                              value={form.swingEngine ?? 'A'}
                              onChange={(e) => patch({ swingEngine: e.target.value as BotConfig['swingEngine'] })}
                            >
                              <option value="A">Engine A — short-term structure</option>
                              <option value="B">Engine B — session breakout</option>
                              <option value="C">Engine C — medium swing</option>
                              <option value="D">Engine D — major structure</option>
                            </select>
                            <p className="mt-1 text-xs leading-5 text-slate-500">{SWING_ENGINE_HELP[form.swingEngine ?? 'A']}</p>
                          </div>
                          <div>
                            <label className={labelCls} htmlFor="bot-swing-profile">Swing profile</label>
                            <select
                              id="bot-swing-profile"
                              className={inputCls}
                              value={form.swingProfile ?? 'classic'}
                              onChange={(e) => patch({ swingProfile: e.target.value as BotConfig['swingProfile'] })}
                            >
                              <option value="fixed_entry">Fixed Entry</option>
                              <option value="classic">Classic</option>
                              <option value="adaptive">Adaptive</option>
                              <option value="wide_exit">Wide Exit</option>
                            </select>
                            <p className="mt-1 text-xs leading-5 text-slate-500">{SWING_PROFILE_HELP[form.swingProfile ?? 'classic']}</p>
                          </div>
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
                    <button type="button" onClick={() => setView('dashboard')} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-[#E3000F] transition hover:underline">
                      <TrendingUp className="h-4 w-4" /> View positions
                    </button>
                    <p className="flex items-start gap-2 text-xs leading-5 text-slate-500">
                      <Clock3 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        While running, the bot checks your configured instrument on the server clock (every ~{pollSeconds} seconds)
                        even with this page closed. Stop it any time above — positions already open keep their stop loss
                        and take profit and close automatically at those levels. Want your own EA instead? Use MT4/MT5
                        <Globe className="mx-1 inline h-3.5 w-3.5" /> from the Platforms menu.
                      </span>
                    </p>
                  </div>
                </div>

                <div className={cardCls}>
                  <h2 className="text-base font-black uppercase tracking-tight text-slate-900">Bot strategies</h2>
                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    Whichever strategy you pick, every entry passes the same risk manager above plus a mandatory
                    stop loss and take profit. Built-in strategies are judged on prices sampled from the live feed
                    every couple of seconds and evaluated on the server clock — treat them as starting points, test in demo mode first, and remember automated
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

                <div className={cardCls}>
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
              </div>

              {/* Right rail: live instrument, trending prices, analytics */}
              <div className="space-y-6">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Selected instrument">
                  <div className="flex items-center gap-3">
                    <AssetBrandLogo symbol={form.symbol} size="md" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-black text-slate-900">
                        {form.symbol}
                        {selectedLive && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />}
                      </p>
                      <p className="truncate text-xs text-slate-500">{selectedQuote?.name || CANONICAL_INSTRUMENTS.find((i) => i.symbol === form.symbol)?.name || ''}</p>
                    </div>
                    <span className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${selectedDirection === 'down' ? 'bg-red-50 text-red-700' : selectedDirection === 'up' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {selectedDirection === 'up' ? <ArrowUpRight size={12} aria-hidden="true" /> : selectedDirection === 'down' ? <ArrowDownRight size={12} aria-hidden="true" /> : null}
                      {formatChange(selectedQuote)}
                    </span>
                  </div>
                  <p className="mt-3 text-2xl font-black tracking-tight text-slate-900">{formatPrice(form.symbol, selectedQuote)}</p>
                  <div className="mt-2">
                    <Sparkline data={selectedQuote?.history ?? []} positive={selectedDirection !== 'down'} />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Bot is watching <strong className="text-slate-700">{form.symbol}</strong> with the <span className="capitalize">{form.strategy.replace('_', ' ')}</span> strategy{selectedQuote ? '' : ' — waiting for a live quote'}.
                  </p>
                </section>

                <section className={cardCls} aria-label="Trending prices">
                  <h2 className="flex items-center gap-2 text-base font-black uppercase tracking-tight text-slate-900">
                    <Flame className="h-4 w-4 text-[#E3000F]" aria-hidden="true" /> Trending now
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-500">Biggest live movers in the feed. Tap one to set it as the bot instrument.</p>
                  {trending.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-500">Live trending prices appear here when the feed connects.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {trending.map((quote) => {
                        const direction = changeDirection(quote);
                        const isSelected = quote.symbol === form.symbol;
                        const ChangeIcon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : ArrowUpRight;
                        return (
                          <li key={quote.symbol}>
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              aria-label={`${quote.symbol} ${quote.name}, ${formatPrice(quote.symbol, quote)}, ${formatChange(quote)}. Use as bot instrument.`}
                              onClick={() => {
                                patch({ symbol: quote.symbol });
                                showToast(`Bot instrument set to ${quote.symbol}. Press Save settings or Start bot to apply.`, 'info');
                              }}
                              className={`flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-50 ${isSelected ? 'bg-red-50 ring-1 ring-red-200' : ''}`}
                            >
                              <AssetBrandLogo symbol={quote.symbol} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-bold text-slate-900">{quote.symbol}</span>
                                <span className="block truncate text-xs text-slate-500">{quote.name}</span>
                              </span>
                              <span className="text-right">
                                <span className="block text-sm font-bold text-slate-900">{formatPrice(quote.symbol, quote)}</span>
                                <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${direction === 'down' ? 'text-red-600' : 'text-emerald-600'}`}>
                                  <ChangeIcon size={12} aria-hidden="true" />{formatChange(quote)}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className={cardCls} aria-label="Session analytics">
                  <h2 className="flex items-center gap-2 text-base font-black uppercase tracking-tight text-slate-900">
                    <BarChart3 className="h-4 w-4 text-[#E3000F]" aria-hidden="true" /> Session analytics
                  </h2>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    {[
                      ['Checks logged', String(analytics.checks)],
                      ['Trades opened', String(analytics.opens)],
                      ['Stops trailed', String(analytics.trails)],
                      ['No-trade skips', String(analytics.skips)],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-center justify-between">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="font-black text-slate-900">{value}</dd>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
                      <dt className="text-slate-500">Bot P&amp;L today</dt>
                      <dd className={`font-black ${status?.botDailyRealizedPnl != null && status.botDailyRealizedPnl < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {status?.botDailyRealizedPnl != null ? `${status.botDailyRealizedPnl >= 0 ? '+' : ''}${status.botDailyRealizedPnl.toFixed(2)}` : '—'}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[11px] leading-5 text-slate-400">Counts from your most recent logged checks. Every check — including skips — is recorded in Recent bot decisions.</p>
                  {latestDecision && (
                    <p className="mt-3 line-clamp-3 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
                      <strong className="text-slate-800">Last check ({timeAgo(new Date(latestDecision.createdAt).getTime(), nowTick)}):</strong> {latestDecision.reason}
                    </p>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
