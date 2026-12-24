import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Link2, RefreshCw, ShieldCheck, ShieldOff, Unplug, Wallet } from 'lucide-react';
import { authHeaders } from '../utils/authHeaders';

/**
 * Axi AI Trader — customer panel.
 *
 * Customers link their own MT4/MT5 account (that link action IS their
 * automated-trading authorization — an administrator cannot grant it for
 * them). Credentials are sent once over TLS, encrypted server-side, and
 * never displayed again. Strategies and risk limits are administrator-owned
 * and read-only here.
 */

const authenticatedFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const headers = await authHeaders(init.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {});
  return fetch(input, { ...init, credentials: 'include', headers });
};

async function readJson(response: Response): Promise<any> {
  try { return await response.json(); } catch { return null; }
}

interface AiAccount {
  id: string;
  platform: string;
  serverName: string;
  loginMasked: string;
  accountType: string;
  status: string;
  linked: boolean;
  lastError?: string | null;
}

interface AiSignal {
  id?: string;
  strategyKey?: string;
  strategyVersion?: number | null;
  symbol?: string;
  side?: string | null;
  price?: number | null;
  confidence?: number | null;
  stopLoss?: number | null;
  takeProfit?: number | null;
  status?: string;
  reason?: string;
  createdAt?: string | null;
}

interface AiOrder {
  id?: string;
  executionId?: string;
  symbol?: string;
  side?: string | null;
  volume?: number | null;
  status?: string;
  strategyKey?: string | null;
  detail?: string;
  createdAt?: string | null;
}

interface AiPerformanceRow {
  accountId?: string | null;
  day?: string | null;
  balance?: number | null;
  equity?: number | null;
  realizedPnl?: number | null;
  floatingPnl?: number | null;
  drawdownPct?: number | null;
  openPositions?: number | null;
}

interface AiOpenPosition {
  id?: string;
  symbol?: string;
  side?: string | null;
  volume?: number | null;
  profit?: number | null;
}

interface AiStatus {
  providerConfigured: boolean;
  encryptionConfigured: boolean;
  executionEnabled: boolean;
  killSwitchActive: boolean;
  accounts: AiAccount[];
  permissions: Record<string, { authorized: boolean }>;
  riskProfile?: {
    riskPerTradePct: number;
    maxDailyLossPct: number;
    maxDrawdownPct: number;
    maxOpenPositions: number;
  };
  strategies?: Array<{ key: string; title: string; version: number; enabled: boolean }>;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Saved · waiting for cloud terminal',
  connecting: 'Connecting…',
  connected: 'Connected',
  disconnected: 'Disconnected',
  suspended: 'Suspended by AxiTrades',
  error: 'Connection error',
};

function StatusChip({ on, label }: { on: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {label}
    </span>
  );
}

export default function AiTraderPanel({ showToast }: { showToast: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Record<string, any>>({});
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [signals, setSignals] = useState<AiSignal[]>([]);
  const [orders, setOrders] = useState<AiOrder[]>([]);
  const [performance, setPerformance] = useState<AiPerformanceRow[]>([]);
  const [openPositions, setOpenPositions] = useState<AiOpenPosition[]>([]);

  const [platform, setPlatform] = useState<'MT4' | 'MT5'>('MT5');
  const [server, setServer] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'demo' | 'live'>('demo');
  const [linking, setLinking] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/ai-trader/status');
      const data = await readJson(response);
      if (response.ok && data?.success) {
        setStatus({
          ...data,
          accounts: Array.isArray(data.accounts) ? data.accounts : [],
          permissions: data.permissions && typeof data.permissions === 'object' ? data.permissions : {},
        });
      }
    } catch {
      // Panel stays in its loading/empty state; the bot page itself is unaffected.
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSignals = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/ai-trader/signals?limit=10');
      const data = await readJson(response);
      if (response.ok && data?.success && Array.isArray(data.signals)) {
        setSignals(data.signals);
      }
    } catch {
      // Signal feed is supplementary; the panel stays usable without it.
    }
  }, []);

  const loadOrdersPerformance = useCallback(async () => {
    try {
      const [ordersRes, perfRes] = await Promise.all([
        authenticatedFetch('/api/ai-trader/orders?limit=10').then(readJson).catch(() => null),
        authenticatedFetch('/api/ai-trader/performance').then(readJson).catch(() => null),
      ]);
      if (ordersRes?.success && Array.isArray(ordersRes.orders)) setOrders(ordersRes.orders);
      if (perfRes?.success) {
        if (Array.isArray(perfRes.performance)) setPerformance(perfRes.performance);
        if (Array.isArray(perfRes.openPositions)) setOpenPositions(perfRes.openPositions);
      }
    } catch {
      // Orders/performance are supplementary; the panel stays usable without them.
    }
  }, []);

  useEffect(() => { void load(); void loadSignals(); void loadOrdersPerformance(); }, [load, loadSignals, loadOrdersPerformance]);

  const linkAccount = async () => {
    if (linking) return;
    if (!server.trim() || !login.trim() || !password) {
      showToast('Enter the broker server, account number and trading password.', 'error');
      return;
    }
    setLinking(true);
    try {
      const response = await authenticatedFetch('/api/ai-trader/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, server: server.trim(), login: login.trim(), password, accountType }),
      });
      const data = await readJson(response);
      setPassword('');
      if (!response.ok || !data?.success) {
        showToast(data?.error || 'Account could not be linked.', 'error');
        return;
      }
      showToast(
        data.account?.status === 'connected'
          ? `Axi AI Trader linked your ${platform} account — the cloud terminal is connected.`
          : `Your ${platform} account was saved encrypted${data.providerConfigured ? ' and is connecting' : ' (cloud terminal activates once MetaApi is configured)'}.`,
        'success',
      );
      await load();
    } catch {
      setPassword('');
      showToast('Account linking failed.', 'error');
    } finally {
      setLinking(false);
    }
  };

  const act = async (account: AiAccount, action: 'refresh' | 'disconnect' | 'snapshot') => {
    setBusyId(account.id);
    try {
      if (action === 'snapshot') {
        const response = await authenticatedFetch(`/api/ai-trader/accounts/${encodeURIComponent(account.id)}/snapshot`);
        const data = await readJson(response);
        if (!response.ok || !data?.success) {
          showToast(data?.error || 'Live snapshot unavailable.', 'error');
          return;
        }
        setSnapshot((prev) => ({ ...prev, [account.id]: data }));
        return;
      }
      const response = await authenticatedFetch(`/api/ai-trader/accounts/${encodeURIComponent(account.id)}/${action}`, { method: 'POST', body: JSON.stringify({}) });
      const data = await readJson(response);
      if (!response.ok || !data?.success) {
        showToast(data?.error || 'Request failed.', 'error');
        return;
      }
      showToast(action === 'disconnect' ? 'Cloud terminal disconnected.' : 'Connection status refreshed.', 'success');
      await load();
    } catch {
      showToast('Request failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (forPlatform: string) => {
    try {
      const response = await authenticatedFetch('/api/ai-trader/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: forPlatform }),
      });
      const data = await readJson(response);
      if (!response.ok || !data?.success) {
        showToast(data?.error || 'Authorization could not be revoked.', 'error');
        return;
      }
      setConfirmRevoke(null);
      showToast(`Automated trading authorization revoked for ${forPlatform}.`, 'success');
      await load();
    } catch {
      showToast('Authorization could not be revoked.', 'error');
    }
  };

  if (loading) {
    return (
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Axi AI Trader loading">
        <div className="animate-pulse space-y-3" aria-hidden="true">
          <div className="h-5 w-56 rounded bg-slate-200" />
          <div className="h-4 w-full max-w-2xl rounded bg-slate-100" />
          <div className="h-4 w-2/3 max-w-xl rounded bg-slate-100" />
          <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="h-10 rounded-lg bg-slate-200" />
            <div className="h-10 rounded-lg bg-slate-200" />
            <div className="h-10 rounded-lg bg-slate-200" />
            <div className="h-10 rounded-lg bg-slate-200" />
            <div className="h-10 rounded-lg bg-slate-200" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-400">Loading Axi AI Trader…</p>
      </section>
    );
  }

  const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/15';
  const labelCls = 'mb-1.5 block text-[0.7rem] font-bold uppercase tracking-[0.12em] text-slate-500';
  const authorizedPlatforms = ['MT4', 'MT5'].filter((p) => status?.permissions?.[p]?.authorized);

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Axi AI Trader">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Bot size={20} className="text-[#E3000F]" aria-hidden="true" />
            Axi AI Trader — MT4/MT5 automation
          </h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">
            Link your own MT4/MT5 account to authorize automated trading. Linking is YOUR authorization —
            AxiTrades administrators manage strategies and risk limits, but can never enable trading on your
            account for you. Credentials are encrypted server-side and never shown again.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusChip on={Boolean(status?.providerConfigured)} label={status?.providerConfigured ? 'MetaApi cloud connected' : 'MetaApi not configured yet'} />
          <StatusChip on={Boolean(status?.executionEnabled)} label={status?.killSwitchActive ? 'Kill switch ON' : status?.executionEnabled ? 'Execution enabled' : 'Execution gated off'} />
        </div>
      </div>

      {/* Link form */}
      <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className={labelCls} htmlFor="ai-platform">Platform</label>
          <select id="ai-platform" className={inputCls} value={platform} onChange={(e) => setPlatform(e.target.value as 'MT4' | 'MT5')}>
            <option value="MT5">MetaTrader 5</option>
            <option value="MT4">MetaTrader 4</option>
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="ai-server">Broker server</label>
          <input id="ai-server" className={inputCls} value={server} onChange={(e) => setServer(e.target.value)} placeholder="e.g. Broker-Demo" autoComplete="off" />
        </div>
        <div>
          <label className={labelCls} htmlFor="ai-login">Account number</label>
          <input id="ai-login" className={inputCls} value={login} onChange={(e) => setLogin(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="Digits only" />
        </div>
        <div>
          <label className={labelCls} htmlFor="ai-password">Trading password</label>
          <input id="ai-password" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" placeholder="Sent once, encrypted" />
        </div>
        <div>
          <label className={labelCls} htmlFor="ai-type">Account type</label>
          <select id="ai-type" className={inputCls} value={accountType} onChange={(e) => setAccountType(e.target.value as 'demo' | 'live')}>
            <option value="demo">Demo (recommended first)</option>
            <option value="live">Live</option>
          </select>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
          <button
            type="button"
            disabled={linking}
            onClick={() => void linkAccount()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            <Link2 size={16} aria-hidden="true" /> {linking ? 'Linking…' : `Link ${platform} account & authorize`}
          </button>
          <p className="text-xs leading-5 text-slate-500">
            Start with a demo account. The password is transmitted once to AxiTrades, encrypted at rest,
            and used only by the MetaApi cloud terminal. Revoke any time below.
          </p>
        </div>
      </div>

      {/* Linked accounts */}
      {status && status.accounts.length > 0 && (
        <div className="mt-4 space-y-3">
          {status.accounts.map((account) => {
            const snap = snapshot[account.id];
            return (
              <div key={account.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-black text-white">{account.platform}</span>
                    <span className="text-sm font-bold text-slate-800">{account.serverName || 'Broker server'}</span>
                    <span className="text-sm text-slate-500">{account.loginMasked} · {account.accountType === 'live' ? 'Live' : 'Demo'}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${account.status === 'connected' ? 'bg-emerald-50 text-emerald-700' : account.status === 'suspended' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                      {STATUS_LABEL[account.status] || account.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" disabled={busyId === account.id} onClick={() => void act(account, 'refresh')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
                      <RefreshCw size={14} aria-hidden="true" /> Refresh
                    </button>
                    <button type="button" disabled={busyId === account.id} onClick={() => void act(account, 'snapshot')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
                      <Wallet size={14} aria-hidden="true" /> Live snapshot
                    </button>
                    <button type="button" disabled={busyId === account.id} onClick={() => void act(account, 'disconnect')} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
                      <Unplug size={14} aria-hidden="true" /> Disconnect
                    </button>
                  </div>
                </div>
                {account.lastError && account.status === 'error' && (
                  <p className="mt-2 text-xs leading-5 text-rose-700">{account.lastError}</p>
                )}
                {snap && (
                  <div className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 sm:grid-cols-4">
                    <span>Balance: <strong>{snap.account?.balance ?? '—'} {snap.account?.currency || ''}</strong></span>
                    <span>Equity: <strong>{snap.account?.equity ?? '—'}</strong></span>
                    <span>Free margin: <strong>{snap.account?.freeMargin ?? '—'}</strong></span>
                    <span>Open positions: <strong>{(snap.positions || []).length}</strong></span>
                    {(snap.positions || []).length > 0 && (
                      <span className="sm:col-span-4 text-xs">
                        {(snap.positions || []).map((p: any) => `${p.type?.includes('SELL') ? 'SELL' : 'BUY'} ${p.symbol} ${p.volume}`).join(' · ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Authorization + admin-owned settings (read-only) */}
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4">
          <h4 className="flex items-center gap-1.5 text-sm font-black text-slate-800"><ShieldCheck size={16} className="text-emerald-600" aria-hidden="true" /> Your authorization</h4>
          {authorizedPlatforms.length === 0 ? (
            <p className="mt-1.5 text-sm leading-6 text-slate-600">No platform authorized yet. Linking an account above grants authorization for that platform only.</p>
          ) : (
            <div className="mt-1.5 space-y-2">
              <p className="text-sm leading-6 text-slate-600">Automated trading is authorized by you for: <strong>{authorizedPlatforms.join(', ')}</strong>.</p>
              {authorizedPlatforms.map((p) => (
                <div key={p}>
                  {confirmRevoke === p ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs font-bold text-rose-800">
                      Revoke {p}? Cloud terminals disconnect.
                      <button type="button" onClick={() => void revoke(p)} className="rounded-md bg-rose-600 px-2.5 py-1 text-white hover:bg-rose-700">Yes, revoke</button>
                      <button type="button" onClick={() => setConfirmRevoke(null)} className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-slate-700">Keep</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setConfirmRevoke(p)} className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50">
                      <ShieldOff size={13} aria-hidden="true" /> Revoke {p} authorization
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <h4 className="text-sm font-black text-slate-800">Your risk limits <span className="font-semibold text-slate-400">(set by AxiTrades)</span></h4>
          {status?.riskProfile ? (
            <ul className="mt-1.5 space-y-0.5 text-sm leading-6 text-slate-600">
              <li>Risk per trade: <strong>{status.riskProfile.riskPerTradePct}%</strong></li>
              <li>Max daily loss: <strong>{status.riskProfile.maxDailyLossPct}%</strong></li>
              <li>Max drawdown: <strong>{status.riskProfile.maxDrawdownPct}%</strong></li>
              <li>Max simultaneous positions: <strong>{status.riskProfile.maxOpenPositions}</strong></li>
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">Defaults apply.</p>
          )}
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <h4 className="text-sm font-black text-slate-800">Strategies <span className="font-semibold text-slate-400">(administrator-managed)</span></h4>
          {status?.strategies && status.strategies.length > 0 ? (
            <ul className="mt-1.5 space-y-0.5 text-sm leading-6 text-slate-600">
              {status.strategies.map((s) => (
                <li key={s.key}>{s.title} <span className="text-slate-400">v{s.version}</span> — <strong className={s.enabled ? 'text-emerald-600' : 'text-slate-400'}>{s.enabled ? 'Enabled' : 'Disabled'}</strong></li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">No strategies published yet.</p>
          )}
        </div>
      </div>

      {/* Latest strategy signals (Stage 3) — advisory feed, read-only */}
      <div className="mt-4 rounded-xl bg-slate-50 p-4">
        <h4 className="text-sm font-black text-slate-800">Latest strategy signals</h4>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">
          Signals are generated by enabled strategies and reconciled across all of them. A signal is not an order.
        </p>
        {signals.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No signals recorded yet. Signals appear here once an administrator enables a strategy and market data is flowing.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {signals.map((signal, index) => (
              <li key={signal.id || `${signal.symbol}-${signal.strategyKey}-${index}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-black text-slate-900">{signal.symbol || '—'}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-black ${signal.side === 'SELL' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    {signal.side === 'SELL' ? 'SELL' : 'BUY'}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {signal.strategyKey || 'strategy'}{signal.strategyVersion ? ` v${signal.strategyVersion}` : ''}
                  </span>
                  {typeof signal.confidence === 'number' && (
                    <span className="text-xs text-slate-500">confidence {Math.round(signal.confidence * 100)}%</span>
                  )}
                  {typeof signal.price === 'number' && (
                    <span className="text-xs text-slate-500">@{signal.price}</span>
                  )}
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${signal.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {signal.status === 'approved' ? 'Approved' : signal.status === 'rejected' ? 'Rejected' : signal.status || 'Pending'}
                  </span>
                  {signal.createdAt && (
                    <span className="ml-auto text-[11px] text-slate-400">{new Date(signal.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  )}
                </div>
                {(signal.stopLoss != null || signal.takeProfit != null) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {signal.stopLoss != null && <>Stop-loss: <strong className="text-slate-700">{signal.stopLoss}</strong></>}
                    {signal.stopLoss != null && signal.takeProfit != null && ' · '}
                    {signal.takeProfit != null && <>Take-profit: <strong className="text-slate-700">{signal.takeProfit}</strong></>}
                  </p>
                )}
                {signal.reason && <p className="mt-1 text-xs leading-5 text-slate-500">{signal.reason}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Strategy orders + performance (Stages 5/8) — read-only */}
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-4">
          <h4 className="text-sm font-black text-slate-800">AI Trader orders</h4>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">Orders placed by enabled strategies on your linked accounts, after every safety gate and risk check.</p>
          {orders.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No strategy orders placed yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {orders.slice(0, 6).map((order, index) => (
                <li key={order.id || order.executionId || index} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
                  <span className="font-black text-slate-900">{order.symbol}</span>
                  <span className={`font-bold ${order.side === 'SELL' ? 'text-rose-700' : 'text-emerald-700'}`}>{order.side === 'SELL' ? 'SELL' : 'BUY'}</span>
                  <span className="text-slate-500">{order.volume} lot</span>
                  <span className={`rounded-full px-2 py-0.5 font-bold ${order.status === 'submitted' ? 'bg-emerald-50 text-emerald-700' : order.status === 'blocked' ? 'bg-amber-50 text-amber-700' : order.status === 'failed' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                    {order.status}
                  </span>
                  {order.strategyKey && <span className="text-slate-400">{order.strategyKey}</span>}
                  {order.status === 'blocked' && order.detail && (
                    <span className="w-full text-slate-500">{order.detail}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <h4 className="text-sm font-black text-slate-800">Performance <span className="font-semibold text-slate-400">(synced from your broker)</span></h4>
          {performance.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">No synced performance yet. Link an account and refresh — figures appear after the next broker sync.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {performance.slice(0, 4).map((row, index) => (
                <li key={row.accountId || index} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                  <span className="font-bold text-slate-800">{row.day || 'today'}</span>
                  {typeof row.balance === 'number' && <> · Balance <strong className="text-slate-900">{row.balance}</strong></>}
                  {typeof row.equity === 'number' && <> · Equity <strong className="text-slate-900">{row.equity}</strong></>}
                  {typeof row.realizedPnl === 'number' && <> · Realized today <strong className={row.realizedPnl < 0 ? 'text-rose-700' : 'text-emerald-700'}>{row.realizedPnl}</strong></>}
                  {typeof row.floatingPnl === 'number' && <> · Floating <strong className={row.floatingPnl < 0 ? 'text-rose-700' : 'text-emerald-700'}>{row.floatingPnl}</strong></>}
                  {typeof row.openPositions === 'number' && <> · Open {row.openPositions}</>}
                </li>
              ))}
            </ul>
          )}
          {openPositions.length > 0 && (
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Open now: {openPositions.map((p) => `${p.side === 'SELL' ? 'SELL' : 'BUY'} ${p.symbol} ${p.volume}`).join(' · ')}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
