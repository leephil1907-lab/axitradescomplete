import { useCallback, useEffect, useState } from 'react';
import { Activity, Bot, PauseCircle, Play, PlayCircle, RefreshCw, Save, ShieldAlert } from 'lucide-react';

/**
 * Axi AI Trader administration.
 *
 * Administrators manage strategy versions, risk limits and account
 * suspension here. By design there is NO control that authorizes automated
 * trading on a customer's account — only the customer can grant that (by
 * linking their own MT4/MT5 account). Risk values are additionally capped
 * server-side by hard safety limits that even administrators cannot exceed.
 */

const API = String(import.meta.env.VITE_ADMIN_API_BASE_URL || '').replace(/\/$/, '');

type Row = Record<string, any>;

async function api(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

const STRATEGY_KEYS = ['trend_following', 'breakout', 'reversal'];
const RISK_FIELDS: Array<{ key: string; label: string; cap: string }> = [
  { key: 'riskPerTradePct', label: 'Risk per trade %', cap: 'cap 2%' },
  { key: 'maxDailyLossPct', label: 'Max daily loss %', cap: 'cap 5%' },
  { key: 'maxDrawdownPct', label: 'Max drawdown %', cap: 'cap 10%' },
  { key: 'maxOpenPositions', label: 'Max simultaneous positions', cap: 'cap 5' },
];

function statusClass(status: string): string {
  if (status === 'connected') return 'status success';
  if (status === 'suspended' || status === 'error') return 'status danger';
  if (status === 'connecting' || status === 'pending') return 'status warning';
  return 'status';
}

export default function AiTraderAdminPanel({ token }: { token: string }) {
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [system, setSystem] = useState<Row>({});
  const [strategies, setStrategies] = useState<Row[]>([]);
  const [risk, setRisk] = useState<Row | null>(null);
  const [audit, setAudit] = useState<Row[]>([]);
  const [signals, setSignals] = useState<Row[]>([]);
  const [orders, setOrders] = useState<Row[]>([]);
  const [performance, setPerformance] = useState<Row[]>([]);
  const [backtestSymbol, setBacktestSymbol] = useState('EURUSD');
  const [backtestStrategy, setBacktestStrategy] = useState('');
  const [backtestOutput, setBacktestOutput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const [globalRisk, setGlobalRisk] = useState<Record<string, string>>({});
  const [userRiskId, setUserRiskId] = useState('');
  const [userRisk, setUserRisk] = useState<Record<string, string>>({});

  const [publishKey, setPublishKey] = useState(STRATEGY_KEYS[0]);
  const [publishTitle, setPublishTitle] = useState('');
  const [publishParams, setPublishParams] = useState('{}');

  const load = useCallback(async () => {
    setError('');
    try {
      const [acc, strats, riskRes, auditRes, signalsRes, ordersRes, perfRes] = await Promise.all([
        api('/api/admin/ai-trader/accounts', token),
        api('/api/admin/ai-trader/strategies', token),
        api('/api/admin/ai-trader/risk-profile', token),
        api('/api/admin/ai-trader/audit-log?limit=30', token),
        api('/api/admin/ai-trader/signals?limit=25', token).catch(() => ({ signals: [] })),
        api('/api/admin/ai-trader/orders?limit=25', token).catch(() => ({ orders: [] })),
        api('/api/admin/ai-trader/performance?limit=25', token).catch(() => ({ performance: [] })),
      ]);
      setSignals(Array.isArray(signalsRes.signals) ? signalsRes.signals : []);
      setOrders(Array.isArray(ordersRes.orders) ? ordersRes.orders : []);
      setPerformance(Array.isArray(perfRes.performance) ? perfRes.performance : []);
      setAccounts(acc.accounts || []);
      setSystem({ providerConfigured: acc.providerConfigured, executionEnabled: acc.executionEnabled, killSwitchActive: acc.killSwitchActive });
      setStrategies(strats.strategies || []);
      setRisk(riskRes);
      setAudit(auditRes.entries || []);
      const g = riskRes.global || {};
      setGlobalRisk({
        riskPerTradePct: String(g.riskPerTradePct ?? ''),
        maxDailyLossPct: String(g.maxDailyLossPct ?? ''),
        maxDrawdownPct: String(g.maxDrawdownPct ?? ''),
        maxOpenPositions: String(g.maxOpenPositions ?? ''),
      });
    } catch (e: any) {
      setError(e?.message || 'Axi AI Trader data could not be loaded.');
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, fn: () => Promise<void>, okMessage?: string) => {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await fn();
      if (okMessage) setNotice(okMessage);
      await load();
    } catch (e: any) {
      setError(e?.message || 'Request failed.');
    } finally {
      setBusy('');
    }
  };

  const toggleAccount = (row: Row) => {
    const suspend = row.status !== 'suspended';
    void run(
      `acc-${row.id}`,
      () => api(`/api/admin/ai-trader/accounts/${encodeURIComponent(row.id)}/${suspend ? 'suspend' : 'resume'}`, token, { method: 'POST', body: JSON.stringify({}) }),
      suspend ? 'Account suspended. Execution is blocked; the customer authorization is untouched.' : 'Suspension lifted. The customer must refresh to reconnect.',
    );
  };

  const toggleStrategy = (row: Row) => {
    void run(
      `strat-${row.key}`,
      () => api(`/api/admin/ai-trader/strategies/${encodeURIComponent(row.key)}/enabled`, token, { method: 'POST', body: JSON.stringify({ enabled: !row.enabled }) }),
      `${row.key} v${row.version} ${!row.enabled ? 'enabled' : 'disabled'}.`,
    );
  };

  const runSignalCycle = () => {
    void run('signals-run', async () => {
      const res = await api('/api/admin/ai-trader/signals/run', token, { method: 'POST', body: JSON.stringify({}) });
      const detail = res.reason
        ? `Signal cycle finished: ${res.reason} (no enabled strategies or no fresh samples).`
        : `Signal cycle persisted ${res.persisted ?? 0} signal(s) — ${res.approved ?? 0} approved, ${res.rejected ?? 0} rejected${res.skippedDuplicates ? `, ${res.skippedDuplicates} duplicate(s) skipped` : ''}.`;
      setNotice(detail);
    });
  };

  const runExecutionCycle = () => {
    void run('execution-run', async () => {
      const res = await api('/api/admin/ai-trader/execution/run', token, { method: 'POST', body: JSON.stringify({}) });
      if (res.reason === 'kill_switch_active') {
        setNotice('Execution halted: the AI Trader kill switch is ON (AI_TRADER_KILL_SWITCH). No orders were considered.');
      } else if (res.reason === 'execution_disabled') {
        setNotice('Execution refused: AI_TRADER_EXECUTION_ENABLED is not "true" on the server. No orders were placed.');
      } else {
        setNotice(`Execution cycle: ${res.submitted ?? 0} submitted, ${res.blocked ?? 0} blocked by gates/risk, ${res.failed ?? 0} failed, ${res.duplicates ?? 0} duplicates skipped.`);
      }
    });
  };

  const runSyncCycle = () => {
    void run('sync-run', async () => {
      const res = await api('/api/admin/ai-trader/sync/run', token, { method: 'POST', body: JSON.stringify({}) });
      setNotice(`Sync complete: ${res.accountsSynced ?? 0} account(s) synced, ${res.accountsFailed ?? 0} failed, ${res.positionsOpen ?? 0} open, ${res.positionsClosed ?? 0} newly closed.`);
    });
  };

  const runBacktest = () => {
    void run('backtest-run', async () => {
      const res = await api('/api/admin/ai-trader/backtest', token, {
        method: 'POST',
        body: JSON.stringify({ symbol: backtestSymbol.trim().toUpperCase(), strategyKey: backtestStrategy || undefined }),
      });
      const bt = res.backtest || {};
      const m = bt.metrics || {};
      setBacktestOutput(
        `${bt.symbol}: ${bt.samplesUsed ?? 0} samples replayed · ${m.trades ?? 0} trades · win rate ${m.winRatePct ?? '—'}% · net ${m.netR ?? '—'}R · max drawdown ${m.maxDrawdownPct ?? '—'}% · final balance ${m.finalBalance ?? '—'} (from ${m.initialBalance ?? '—'}). Sample-based simulation only — not evidence of future profitability.`,
      );
    });
  };

  const publish = () => {
    let params: unknown;
    try {
      params = JSON.parse(publishParams || '{}');
    } catch {
      setError('Strategy params must be valid JSON.');
      return;
    }
    void run(
      'publish',
      () => api('/api/admin/ai-trader/strategies', token, { method: 'POST', body: JSON.stringify({ strategyKey: publishKey, title: publishTitle.trim() || undefined, params }) }),
      `Published new ${publishKey} version (starts disabled — enable explicitly when ready).`,
    );
  };

  const saveRisk = (scope: 'global' | 'user') => {
    const source = scope === 'global' ? globalRisk : userRisk;
    const body: Record<string, number> = {};
    for (const field of RISK_FIELDS) {
      const raw = source[field.key];
      if (raw !== undefined && raw !== '') {
        const value = Number(raw);
        if (!Number.isFinite(value)) {
          setError(`${field.label} must be a number.`);
          return;
        }
        body[field.key] = value;
      }
    }
    const path = scope === 'global'
      ? '/api/admin/ai-trader/risk-profile/global'
      : `/api/admin/ai-trader/risk-profile/user/${encodeURIComponent(userRiskId.trim())}`;
    if (scope === 'user' && !userRiskId.trim()) {
      setError('Enter the customer user ID for the per-user override.');
      return;
    }
    void run('risk-' + scope, () => api(path, token, { method: 'PUT', body: JSON.stringify(body) }), 'Risk profile saved (hard safety caps enforced server-side).');
  };

  const riskInput = (draft: Record<string, string>, setDraft: (next: Record<string, string>) => void, field: { key: string; label: string; cap: string }) => (
    <label key={field.key} className="form-field">
      {field.label} <small style={{ color: '#697281' }}>({field.cap})</small>
      <input
        type="number"
        step="any"
        min="0"
        value={draft[field.key] ?? ''}
        onChange={(e) => setDraft({ ...draft, [field.key]: e.target.value })}
      />
    </label>
  );

  return (
    <>
      <div className="page-intro">
        <div>
          <h2>Axi AI Trader</h2>
          <p>MetaApi-linked MT4/MT5 automation. You manage strategies, risk limits and suspensions — customers alone authorize trading on their own accounts.</p>
        </div>
        <span className={system.providerConfigured ? 'source-good' : 'source-warn'}>
          {system.providerConfigured
            ? (system.executionEnabled ? 'MetaApi configured · execution enabled' : 'MetaApi configured · execution gated off')
            : 'MetaApi not configured'}
        </span>
      </div>

      {error && <div className="error-box"><ShieldAlert size={15} /> <span>{error}</span></div>}
      {notice && <div className="notice"><span>{notice}</span></div>}

      <article className="panel">
        <div className="panel-head">
          <div><h3>Connected accounts</h3><p>Customer-linked MT4/MT5 accounts (credentials never shown)</p></div>
          <button className="text-button" onClick={() => void load()} disabled={Boolean(busy)}><RefreshCw size={14} /> Refresh</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th>Platform</th><th>Server / Login</th><th>Type</th><th>Authorized</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {accounts.map((row) => (
                <tr key={row.id}>
                  <td><b>{row.userEmail || row.userId}</b></td>
                  <td>{row.platform}</td>
                  <td>{row.serverName || '—'}<small>{row.loginMasked}</small></td>
                  <td>{row.accountType === 'live' ? 'Live' : 'Demo'}</td>
                  <td><span className={row.authorized ? 'status success' : 'status'}>{row.authorized ? 'Customer authorized' : 'Not authorized'}</span></td>
                  <td><span className={statusClass(String(row.status))}>{row.status}</span></td>
                  <td className="actions">
                    <button className="row-button" disabled={busy === `acc-${row.id}`} onClick={() => toggleAccount(row)}>
                      {row.status === 'suspended' ? <><PlayCircle size={13} /> Resume</> : <><PauseCircle size={13} /> Suspend</>}
                    </button>
                  </td>
                </tr>
              ))}
              {accounts.length === 0 && <tr><td colSpan={7} className="empty-cell">No customers have linked an MT account yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <p style={{ color: '#697281', fontSize: 11, marginTop: 10 }}>
          Suspension blocks execution immediately but never alters the customer&apos;s authorization grant — and there is intentionally no control here that can authorize trading for a customer.
        </p>
      </article>

      <div className="two-col">
        <article className="panel">
          <div className="panel-head"><div><h3>Strategies</h3><p>Active version per engine; new versions publish disabled</p></div></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Strategy</th><th>Version</th><th>State</th><th>Action</th></tr></thead>
              <tbody>
                {strategies.filter((s) => s.isActive).map((row) => (
                  <tr key={row.id}>
                    <td><b>{row.key}</b><small>{row.title}</small></td>
                    <td>v{row.version}</td>
                    <td><span className={row.enabled ? 'status success' : 'status warning'}>{row.enabled ? 'Enabled' : 'Disabled'}</span></td>
                    <td className="actions">
                      <button className="row-button" disabled={busy === `strat-${row.key}`} onClick={() => toggleStrategy(row)}>
                        {row.enabled ? <><PauseCircle size={13} /> Disable</> : <><PlayCircle size={13} /> Enable</>}
                      </button>
                    </td>
                  </tr>
                ))}
                {strategies.length === 0 && <tr><td colSpan={4} className="empty-cell">No strategy versions.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="adjust-box">
            <h3>Publish new version</h3>
            <p>Publishing makes the new version active but keeps it disabled until you enable it explicitly.</p>
            <div className="control-fields">
              <label className="form-field">Strategy
                <select value={publishKey} onChange={(e) => setPublishKey(e.target.value)}>
                  {STRATEGY_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </label>
              <label className="form-field">Title (optional)
                <input value={publishTitle} onChange={(e) => setPublishTitle(e.target.value)} placeholder="e.g. Trend Following" />
              </label>
            </div>
            <label className="form-field">Parameters (JSON object)
              <textarea rows={4} value={publishParams} onChange={(e) => setPublishParams(e.target.value)} style={{ width: '100%', marginTop: 8 }} />
            </label>
            <button className="primary" disabled={busy === 'publish'} onClick={publish} style={{ marginTop: 10 }}>
              <Bot size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Publish version
            </button>
          </div>
        </article>

        <article className="panel">
          <div className="panel-head"><div><h3>Risk limits</h3><p>Global defaults within hard safety caps (2% / 5% / 10% / 5)</p></div></div>
          <div className="control-fields">
            {RISK_FIELDS.map((f) => riskInput(globalRisk, setGlobalRisk, f))}
          </div>
          <button className="primary" disabled={busy === 'risk-global'} onClick={() => saveRisk('global')} style={{ marginTop: 10 }}>
            <Save size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Save global limits
          </button>
          {risk?.userOverrides?.length > 0 && (
            <p style={{ color: '#697281', fontSize: 11, marginTop: 12 }}>
              Per-user overrides: {risk.userOverrides.map((u: Row) => u.userId).join(', ')}
            </p>
          )}
          <div className="adjust-box">
            <h3>Per-customer override</h3>
            <p>Only fields you fill in change; everything else inherits the global profile. Caps still enforced.</p>
            <label className="form-field">Customer user ID
              <input value={userRiskId} onChange={(e) => setUserRiskId(e.target.value)} placeholder="axi_users.id" />
            </label>
            <div className="control-fields" style={{ marginTop: 10 }}>
              {RISK_FIELDS.map((f) => riskInput(userRisk, setUserRisk, f))}
            </div>
            <button className="primary" disabled={busy === 'risk-user'} onClick={() => saveRisk('user')} style={{ marginTop: 10 }}>
              <Save size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Save customer limits
            </button>
          </div>
        </article>
      </div>

      <article className="panel">
        <div className="panel-head">
          <div><h3>Strategy signals</h3><p>Stage 3 signal engine output — enabled strategies over live samples, reconciled before persistence. Signals are not orders.</p></div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="text-button" onClick={runSignalCycle} disabled={Boolean(busy)}><Play size={14} /> Run signal cycle</button>
            <button className="text-button" onClick={runExecutionCycle} disabled={Boolean(busy)}><PlayCircle size={14} /> Run execution</button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Symbol</th><th>Side</th><th>Strategy</th><th>Confidence</th><th>Price</th><th>Status</th><th>Reason</th></tr></thead>
            <tbody>
              {signals.map((row, i) => (
                <tr key={row.id ?? i}>
                  <td><b>{row.symbol}</b></td>
                  <td><span className={row.side === 'SELL' ? 'status danger' : 'status success'}>{row.side === 'SELL' ? 'SELL' : 'BUY'}</span></td>
                  <td>{row.strategyKey}<small>v{row.strategyVersion ?? '—'}</small></td>
                  <td>{typeof row.confidence === 'number' ? `${Math.round(row.confidence * 100)}%` : '—'}</td>
                  <td>{row.price ?? '—'}</td>
                  <td><span className={row.status === 'approved' ? 'status success' : 'status'}>{row.status}</span></td>
                  <td>{row.reason}<small>{row.createdAt ? new Date(row.createdAt).toLocaleString() : ''}</small></td>
                </tr>
              ))}
              {signals.length === 0 && <tr><td colSpan={7} className="empty-cell">No signals recorded yet. Enable a strategy and run a cycle (or wait for the scheduler).</td></tr>}
            </tbody>
          </table>
        </div>
        <p style={{ color: '#697281', fontSize: 11, marginTop: 10 }}>
          <Activity size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          The scheduler runs automatically every ~30s when enabled (<code>AI_TRADER_SIGNAL_POLL_SECONDS</code>). Execution gates still block every order until Stage 4/5 checks pass.
        </p>
      </article>

      <article className="panel">
        <div className="panel-head">
          <div><h3>Strategy orders</h3><p>Execution of approved signals — every order passed the execution gate and the Stage 4 risk engine. Blocked rows show exactly why.</p></div>
          <button className="text-button" onClick={runSyncCycle} disabled={Boolean(busy)}><RefreshCw size={14} /> Sync accounts now</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Symbol</th><th>Side</th><th>Volume</th><th>Strategy</th><th>Status</th><th>Detail</th></tr></thead>
            <tbody>
              {orders.map((row, i) => (
                <tr key={row.id ?? i}>
                  <td><b>{row.symbol}</b><small>{row.createdAt ? new Date(row.createdAt).toLocaleString() : ''}</small></td>
                  <td><span className={row.side === 'SELL' ? 'status danger' : 'status success'}>{row.side === 'SELL' ? 'SELL' : 'BUY'}</span></td>
                  <td>{row.volume}</td>
                  <td>{row.strategyKey || '—'}<small>{row.signalId ? `signal ${String(row.signalId).slice(0, 18)}…` : ''}</small></td>
                  <td><span className={row.status === 'submitted' ? 'status success' : row.status === 'failed' ? 'status danger' : row.status === 'blocked' ? 'status warning' : 'status'}>{row.status}</span></td>
                  <td>{row.detail || '—'}</td>
                </tr>
              ))}
              {orders.length === 0 && <tr><td colSpan={6} className="empty-cell">No strategy orders yet. Execution also requires AI_TRADER_EXECUTION_ENABLED=true on the server.</td></tr>}
            </tbody>
          </table>
        </div>
        <h3 style={{ marginTop: 18 }}>Performance by account</h3>
        <p style={{ color: '#697281', fontSize: 12 }}>Synced from brokers (Stage 8). Realized P&L closes from broker history-deals when available.</p>
        <div className="table-wrap" style={{ marginTop: 8 }}>
          <table>
            <thead><tr><th>Account</th><th>Day</th><th>Balance</th><th>Equity</th><th>Realized</th><th>Floating</th><th>Drawdown</th><th>Open</th></tr></thead>
            <tbody>
              {performance.map((row, i) => (
                <tr key={row.id ?? i}>
                  <td><b>{row.accountId}</b></td>
                  <td>{row.day}</td>
                  <td>{row.balance ?? '—'}</td>
                  <td>{row.equity ?? '—'}</td>
                  <td>{row.realizedPnl ?? '—'}<small>{row.closedTrades ?? 0} closed · {row.winningTrades ?? 0} won</small></td>
                  <td>{row.floatingPnl ?? '—'}</td>
                  <td>{row.drawdownPct ?? '—'}%</td>
                  <td>{row.openPositions ?? '—'}</td>
                </tr>
              ))}
              {performance.length === 0 && <tr><td colSpan={8} className="empty-cell">No synced performance yet — run a sync once an account is connected.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="adjust-box">
          <h3>Backtest (stored samples)</h3>
          <p>Replays the stored live samples (~45-minute window) through the selected strategy. For longer history, supply samples via the API. Simulation only — never a profitability claim.</p>
          <div className="control-fields">
            <label className="form-field">Symbol
              <input value={backtestSymbol} onChange={(e) => setBacktestSymbol(e.target.value)} placeholder="EURUSD" />
            </label>
            <label className="form-field">Strategy
              <select value={backtestStrategy} onChange={(e) => setBacktestStrategy(e.target.value)}>
                <option value="">All active</option>
                {STRATEGY_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
          </div>
          <button className="primary" disabled={busy === 'backtest-run'} onClick={runBacktest} style={{ marginTop: 10 }}>
            <Activity size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Run backtest
          </button>
          {backtestOutput && <p style={{ marginTop: 10, fontSize: 13 }}>{backtestOutput}</p>}
        </div>
      </article>

      <article className="panel">
        <div className="panel-head"><div><h3>Audit log</h3><p>Administrative AI Trader activity (newest first)</p></div></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Action</th><th>Actor</th><th>Target</th><th>Metadata</th></tr></thead>
            <tbody>
              {audit.map((row, i) => (
                <tr key={row.id ?? i}>
                  <td><b>{row.action}</b></td>
                  <td>{row.actor}</td>
                  <td>{row.target_user_id || 'System'}</td>
                  <td><code>{JSON.stringify(row.metadata || {})}</code></td>
                </tr>
              ))}
              {audit.length === 0 && <tr><td colSpan={4} className="empty-cell">No audit entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </article>
    </>
  );
}
