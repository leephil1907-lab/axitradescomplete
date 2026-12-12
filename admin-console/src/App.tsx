import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronRight,
  CircleAlert, ClipboardList, CreditCard, LayoutDashboard, LockKeyhole,
  LogOut, RefreshCw, Search, ShieldCheck, Users, Wallet, XCircle, FileCheck, MessageCircle, Mail, Send
} from 'lucide-react';

const API = String(import.meta.env.VITE_ADMIN_API_BASE_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'axi_admin_token';

type Row = Record<string, any>;
type LoadState = { data: Row[]; source: string; error: string };
const emptyState = (): LoadState => ({ data: [], source: 'unavailable', error: '' });

async function api(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...(init.headers || {})
    },
    cache: 'no-store'
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body;
}

function money(value: unknown, currency = 'USD') {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
}
function date(value: unknown) {
  if (!value) return '—';
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}
function stateClass(value: unknown) {
  const s = String(value || '').toLowerCase();
  if (s.includes('reject') || s.includes('suspend') || s.includes('restrict') || s.includes('fail')) return 'danger';
  if (s.includes('pending') || s.includes('review') || s.includes('await')) return 'warning';
  if (s.includes('credit') || s.includes('approv') || s.includes('active') || s.includes('verified')) return 'success';
  return 'neutral';
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [active, setActive] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<LoadState>(emptyState());
  const [funding, setFunding] = useState<LoadState>(emptyState());
  const [withdrawals, setWithdrawals] = useState<LoadState>(emptyState());
  const [activity, setActivity] = useState<LoadState>(emptyState());
  const [kyc, setKyc] = useState<LoadState>(emptyState());
  const [conversations, setConversations] = useState<LoadState>(emptyState());
  const [emailHistory, setEmailHistory] = useState<LoadState>(emptyState());
  const [selectedConversation, setSelectedConversation] = useState<Row | null>(null);
  const [chatMessages, setChatMessages] = useState<Row[]>([]);
  const [chatReply, setChatReply] = useState('');
  const [emailDraft, setEmailDraft] = useState({ userId: '', email: '', subject: '', title: '', message: '' });
  const [riskDraft, setRiskDraft] = useState('NORMAL');
  const [statusDraft, setStatusDraft] = useState('Pending');
  const [notesDraft, setNotesDraft] = useState('');
  const [methods, setMethods] = useState<Row | null>(null);
  const [methodSource, setMethodSource] = useState('unavailable');
  const [selectedUser, setSelectedUser] = useState<Row | null>(null);
  const [adjustment, setAdjustment] = useState({ amount: '', reason: '' });
  const [busyAction, setBusyAction] = useState('');

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken('');
    setAdminEmail('');
    setSelectedUser(null);
  }, []);

  const load = useCallback(async (authToken = token) => {
    if (!authToken) return;
    setLoading(true);
    setNotice('');
    const read = async (path: string, key: string): Promise<LoadState> => {
      try {
        const result = await api(path, authToken);
        return { data: Array.isArray(result[key]) ? result[key] : [], source: result.source || 'api', error: '' };
      } catch (error: any) {
        return { data: [], source: 'unavailable', error: error.message || 'Unable to load records' };
      }
    };
    const [u, f, w, a, k, chats, emails, p] = await Promise.all([
      read('/api/users', 'users'),
      read('/api/admin/funding/pending', 'deposits'),
      read('/api/admin/withdrawals/pending', 'withdrawals'),
      read('/api/admin/activity?limit=200', 'logs'),
      read('/api/kyc/list', 'submissions'),
      read('/api/admin/support/conversations', 'conversations'),
      read('/api/admin/email-history', 'emails'),
      api('/api/admin/payment-methods', authToken).catch((error: any) => ({ success: false, error: error.message }))
    ]);
    setUsers(u); setFunding(f); setWithdrawals(w); setActivity(a); setKyc(k); setConversations(chats); setEmailHistory(emails);
    if (p.success) { setMethods(p.methods || {}); setMethodSource(p.source || 'api'); }
    else { setMethods(null); setMethodSource('unavailable'); }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    api('/api/admin/session', token)
      .then(result => { setAdminEmail(result.admin?.email || 'Administrator'); void load(token); })
      .catch(() => logout());
  }, [token, load, logout]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setLoggingIn(true); setLoginError('');
    try {
      const response = await fetch(API + '/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.token) throw new Error(result.error || 'Administrator sign-in failed');
      sessionStorage.setItem(TOKEN_KEY, result.token);
      setToken(result.token); setPassword('');
    } catch (error: any) {
      setLoginError(error.message || 'Administrator sign-in failed');
    } finally { setLoggingIn(false); }
  };

  const action = async (key: string, path: string, body?: Row, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyAction(key); setNotice('');
    try {
      await api(path, token, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      setNotice('Action completed and acknowledged by the server.');
      await load();
      if (selectedUser) {
        const refreshed = await api(`/api/admin/users/${encodeURIComponent(selectedUser.id)}`, token).catch(() => null);
        if (refreshed?.user) setSelectedUser(refreshed.user);
      }
    } catch (error: any) { setNotice(error.message || 'Action failed'); }
    finally { setBusyAction(''); }
  };

  const selectUser = (user: Row) => {
    setSelectedUser(user);
    setRiskDraft(String(user.risk_status || 'NORMAL'));
    setStatusDraft(String(user.status || 'Pending'));
    setNotesDraft(String(user.admin_notes || ''));
  };

  const openConversation = async (row: Row) => {
    setSelectedConversation(row);
    setChatMessages([]);
    try {
      const result = await api(`/api/admin/support/conversations/${encodeURIComponent(row.id)}/messages`, token);
      setChatMessages(Array.isArray(result.messages) ? result.messages : []);
      await load();
    } catch (error: any) {
      setNotice(error.message || 'Conversation could not be opened.');
    }
  };

  const sendChatReply = async () => {
    if (!selectedConversation || !chatReply.trim()) return;
    setBusyAction('chat-reply');
    try {
      await api(`/api/admin/support/conversations/${encodeURIComponent(selectedConversation.id)}/reply`, token, {
        method: 'POST', body: JSON.stringify({ message: chatReply.trim() })
      });
      setChatReply('');
      await openConversation(selectedConversation);
      setNotice('Reply saved to the customer conversation.');
    } catch (error: any) {
      setNotice(error.message || 'Reply could not be sent.');
    } finally { setBusyAction(''); }
  };

  const sendBrandedEmail = async () => {
    if (!emailDraft.subject.trim() || !emailDraft.message.trim() || (!emailDraft.userId && !emailDraft.email.trim())) return;
    setBusyAction('email-send');
    try {
      await api('/api/admin/send-email', token, {
        method: 'POST', body: JSON.stringify(emailDraft)
      });
      setNotice('Branded email was accepted by the configured SMTP service.');
      setEmailDraft({ userId: '', email: '', subject: '', title: '', message: '' });
      await load();
    } catch (error: any) {
      setNotice(error.message || 'Email delivery failed.');
      await load();
    } finally { setBusyAction(''); }
  };

  const openKycDocument = async (fileId: string) => {
    const popup = window.open('about:blank', '_blank');
    try {
      const response = await fetch(API + `/api/kyc/files/${encodeURIComponent(fileId)}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store'
      });
      if (!response.ok) throw new Error('KYC document could not be retrieved.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      if (popup) popup.location.href = url;
      else {
        const link = document.createElement('a');
        link.href = url; link.download = 'axi-kyc-document'; link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error: any) {
      popup?.close();
      setNotice(error.message || 'KYC document could not be opened.');
    }
  };

  const prepareUserEmail = (user: Row) => {
    setEmailDraft({ userId: String(user.id), email: String(user.email || ''), subject: '', title: '', message: '' });
    setSelectedUser(null);
    setActive('email');
  };

  const filteredUsers = useMemo(() => users.data.filter(u =>
    [u.name, u.email, u.id, u.phone].some(v => String(v || '').toLowerCase().includes(query.toLowerCase()))
  ), [users.data, query]);

  const stats = [
    { label: 'Registered accounts', value: users.data.length, icon: Users },
    { label: 'Pending funding', value: funding.data.length, icon: Wallet },
    { label: 'Withdrawal reviews', value: withdrawals.data.length, icon: ArrowUpFromLine },
    { label: 'Audit events', value: activity.data.length, icon: Activity }
  ];

  if (!token) return (
    <main className="login-shell">
      <form className="login-card" onSubmit={login}>
        <div className="brand-mark"><ShieldCheck size={22} /></div>
        <p className="eyebrow">AXI / PRIVATE ACCESS</p>
        <h1>Administrator sign in</h1>
        <p className="muted">This console is separate from the public trading website.</p>
        <label>Administrator email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        {loginError && <div className="error-box"><CircleAlert size={16} />{loginError}</div>}
        <button className="primary full" disabled={loggingIn}>{loggingIn ? 'Authenticating…' : 'Sign in securely'}</button>
        <div className="login-foot"><LockKeyhole size={14} /> 12-hour signed administrator session</div>
      </form>
    </main>
  );

  const nav = [
    ['overview', 'Overview', LayoutDashboard],
    ['accounts', 'Accounts', Users],
    ['kyc', 'KYC review', FileCheck],
    ['funding', 'Funding queue', ArrowDownToLine],
    ['withdrawals', 'Withdrawals', ArrowUpFromLine],
    ['chat', 'Live chat', MessageCircle],
    ['email', 'Email centre', Mail],
    ['activity', 'Audit activity', ClipboardList],
    ['payments', 'Payment setup', CreditCard]
  ] as const;

  const sourceNotice = (s: LoadState) => s.source === 'fallback'
    ? <div className="error-box compact"><CircleAlert size={15} />Fallback storage detected. Financial and account-changing actions are disabled for this dataset.</div>
    : s.error ? <div className="error-box compact"><CircleAlert size={15} />{s.error}</div> : null;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand"><span className="brand-mark small"><ShieldCheck size={18} /></span><div><b>AXI CONTROL</b><small>Independent admin console</small></div></div>
        <div className="side-label">WORKSPACE</div>
        <nav>{nav.map(([key, label, Icon]) => <button key={key} className={active === key ? 'nav-item active' : 'nav-item'} onClick={() => setActive(key)}><Icon size={17}/><span>{label}</span>{key === 'funding' && funding.data.length > 0 && <i>{funding.data.length}</i>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="secure-line"><span className="pulse-dot"/><span>Authenticated session</span></div><small>{adminEmail}</small><button className="logout" onClick={logout}><LogOut size={16}/> Sign out</button></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div><p className="eyebrow">AXI INTERNATIONAL / ADMINISTRATION</p><h1>{nav.find(n => n[0] === active)?.[1]}</h1></div>
          <div className="top-actions"><span className="admin-chip"><span className="pulse-dot"/>{adminEmail}</span><button className="icon-button" onClick={() => void load()} disabled={loading} aria-label="Refresh"><RefreshCw size={17} className={loading ? 'spin' : ''}/></button></div>
        </header>

        {notice && <div className="notice"><CheckCircle2 size={16}/>{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}

        {active === 'overview' && <section className="content">
          <div className="page-intro"><div><h2>Operations overview</h2><p>Live records returned by the AXI backend. No sample records are inserted.</p></div><span className="data-source"><span className="pulse-dot"/>Server data</span></div>
          <div className="stat-grid">{stats.map(({label,value,icon:Icon}) => <article className="stat-card" key={label}><div className="stat-icon"><Icon size={18}/></div><p>{label}</p><strong>{value}</strong></article>)}</div>
          <div className="two-col">
            <article className="panel"><div className="panel-head"><div><h3>Funding awaiting review</h3><p>Server-side payment records only</p></div><button className="text-button" onClick={() => setActive('funding')}>Open queue <ChevronRight size={15}/></button></div>{sourceNotice(funding)}<RecordList rows={funding.data.slice(0,5)} primary={r => r.userEmail} secondary={r => `${r.method || 'Funding'} · ${date(r.receivedAt || r.created_at)}`} trailing={r => money(r.amount,r.currency)} empty="No pending funding records." /></article>
            <article className="panel"><div className="panel-head"><div><h3>Withdrawal reviews</h3><p>Requests awaiting administrator review</p></div><button className="text-button" onClick={() => setActive('withdrawals')}>Open queue <ChevronRight size={15}/></button></div>{sourceNotice(withdrawals)}<RecordList rows={withdrawals.data.slice(0,5)} primary={r => r.user_email} secondary={r => `${r.method || 'Withdrawal'} · ${date(r.created_at)}`} trailing={r => money(r.amount,r.currency)} empty="No withdrawal reviews." /></article>
          </div>
          <article className="panel"><div className="panel-head"><div><h3>Recent audit activity</h3><p>Administrative and account events</p></div><button className="text-button" onClick={() => setActive('activity')}>View audit log <ChevronRight size={15}/></button></div>{sourceNotice(activity)}<RecordList rows={activity.data.slice(0,7)} primary={r => r.action} secondary={r => `${r.actor} · ${date(r.created_at)}`} trailing={r => r.target_email || r.target_user_id || 'System'} empty="No audit records returned." /></article>
        </section>}

        {active === 'accounts' && <section className="content">
          <div className="page-intro"><div><h2>Client accounts</h2><p>Account records from the configured persistence source.</p></div><span className={users.source === 'postgres' ? 'source-good' : 'source-warn'}>{users.source}</span></div>
          {sourceNotice(users)}
          <div className="toolbar"><div className="searchbox"><Search size={16}/><input placeholder="Search name, email or account ID" value={query} onChange={e => setQuery(e.target.value)}/></div><span>{filteredUsers.length} records</span></div>
          <div className="table-wrap"><table><thead><tr><th>Client</th><th>Account ID</th><th>Verification</th><th>Status</th><th>Balance</th><th></th></tr></thead><tbody>
            {filteredUsers.map(u => <tr key={u.id}><td><b>{u.name || '—'}</b><small>{u.email}</small></td><td className="mono">{u.id}</td><td><span className={`status ${stateClass(u.kyc_status || u.kycStatus)}`}>{u.kyc_status || u.kycStatus || 'Unknown'}</span></td><td><span className={`status ${stateClass(u.status)}`}>{u.status || 'Unknown'}</span></td><td>{money(u.balance)}</td><td><button className="row-button" disabled={users.source!=="postgres"} onClick={async () => { const d=await api(`/api/admin/users/${encodeURIComponent(u.id)}`,token).catch((e:any)=>({error:e.message})); if(d.user)selectUser(d.user); else setNotice(d.error || 'Account details unavailable'); }}>Manage <ChevronRight size={14}/></button></td></tr>)}
            {filteredUsers.length===0 && <tr><td colSpan={6} className="empty-cell">{users.error || 'No matching accounts.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'funding' && <section className="content">
          <div className="page-intro"><div><h2>Funding review queue</h2><p>Crediting changes account balances and writes an immutable ledger entry.</p></div><span className="source-good">{funding.source}</span></div>
          {sourceNotice(funding)}
          <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Client</th><th>Method</th><th>Amount</th><th>Received</th><th>Actions</th></tr></thead><tbody>
            {funding.data.map(r => <tr key={r.id}><td className="mono">{r.id}</td><td>{r.userEmail || 'Unmatched account'}</td><td>{r.method || '—'}</td><td>{money(r.amount,r.currency)}</td><td>{date(r.receivedAt || r.created_at)}</td><td className="actions"><button className="approve" disabled={funding.source!=='postgres'||busyAction===r.id} onClick={() => void action(r.id,`/api/admin/funding/${encodeURIComponent(r.id)}/credit`,{},`Credit ${money(r.amount,r.currency)} to ${r.userEmail}? The backend will validate the account and create the ledger entry.`)}>Credit</button><button className="reject" disabled={funding.source!=='postgres'||busyAction===r.id} onClick={() => {const reason=window.prompt('Reason for rejecting this funding record:');if(reason?.trim())void action(r.id,`/api/admin/funding/${encodeURIComponent(r.id)}/reject`,{reason},`Reject funding record ${r.id}?`)}}>Reject</button></td></tr>)}
            {funding.data.length===0 && <tr><td colSpan={6} className="empty-cell">{funding.error || 'No pending funding records.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'withdrawals' && <section className="content">
          <div className="page-intro"><div><h2>Withdrawal requests</h2><p>Approval records a review decision. It does not send funds to a payment provider.</p></div><span className="source-good">{withdrawals.source}</span></div>
          {sourceNotice(withdrawals)}
          <div className="table-wrap"><table><thead><tr><th>Request</th><th>Client</th><th>Method</th><th>Amount</th><th>Destination</th><th>Actions</th></tr></thead><tbody>
            {withdrawals.data.map(r => <tr key={r.id}><td className="mono">{r.id}<small>{date(r.created_at)}</small></td><td>{r.user_email}</td><td>{r.method}</td><td>{money(r.amount,r.currency)}</td><td className="mono">{r.destination?.address || r.destination?.accountNumber || r.destination?.walletEmail || 'Restricted details'}</td><td className="actions"><button className="approve" disabled={withdrawals.source!=='postgres'||busyAction===r.id} onClick={() => void action(r.id,`/api/admin/withdrawals/${encodeURIComponent(r.id)}/approve`,{},`Approve review status for withdrawal ${r.id}? This does not initiate a payout.`)}>Approve review</button><button className="reject" disabled={withdrawals.source!=='postgres'||busyAction===r.id} onClick={() => {const reason=window.prompt('Reason for rejecting this withdrawal:');if(reason?.trim())void action(r.id,`/api/admin/withdrawals/${encodeURIComponent(r.id)}/reject`,{reason},`Reject withdrawal ${r.id} and release its held balance?`)}}>Reject</button></td></tr>)}
            {withdrawals.data.length===0 && <tr><td colSpan={6} className="empty-cell">{withdrawals.error || 'No pending withdrawal requests.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'activity' && <section className="content">
          <div className="page-intro"><div><h2>Audit activity</h2><p>Chronological server-side audit records. Missing persistence is shown as unavailable.</p></div><span className={activity.source==='postgres'?'source-good':'source-warn'}>{activity.source}</span></div>
          {sourceNotice(activity)}
          <div className="table-wrap"><table><thead><tr><th>Event</th><th>Actor</th><th>Target</th><th>Time</th><th>Metadata</th></tr></thead><tbody>
            {activity.data.map(r => <tr key={r.id}><td><b>{r.action}</b></td><td>{r.actor}</td><td>{r.target_email || r.target_user_id || 'System'}</td><td>{date(r.created_at)}</td><td><code>{JSON.stringify(r.metadata || {})}</code></td></tr>)}
            {activity.data.length===0 && <tr><td colSpan={5} className="empty-cell">{activity.error || 'No audit activity returned.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'payments' && <section className="content">
          <div className="page-intro"><div><h2>Payment configuration</h2><p>Read-only view of configured destinations. Editing is withheld until persistent storage is confirmed.</p></div><span className={methodSource==='postgres'?'source-good':'source-warn'}>{methodSource}</span></div>
          {methods ? <pre className="json-panel">{JSON.stringify(methods,null,2)}</pre> : <div className="empty-panel">Payment configuration is unavailable from the backend.</div>}
        </section>}

        <footer className="footer-note"><LockKeyhole size={14}/> Privileged operations are validated by the AXI backend. Every balance or account-control change requires a separate administrator action.</footer>
      </main>

      {selectedUser && <div className="modal-backdrop" onClick={() => setSelectedUser(null)}><section className="user-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head"><div><p className="eyebrow">ACCOUNT CONTROL</p><h2>{selectedUser.name || selectedUser.email}</h2><p>{selectedUser.email}</p></div><button className="icon-button" onClick={() => setSelectedUser(null)}>×</button></div>
        <div className="detail-grid"><span>Account ID</span><b>{selectedUser.id}</b><span>Balance</span><b>{money(selectedUser.balance)}</b><span>KYC</span><b>{selectedUser.kyc_status || selectedUser.kycStatus || 'Unknown'}</b><span>Account status</span><b>{selectedUser.status || 'Unknown'}</b></div>
        <div className="control-list">{[['allow_login','Login access'],['allow_trading','Trading access'],['allow_deposits','Deposits'],['allow_withdrawals','Withdrawals']].map(([key,label])=><button key={key} className="control-row" onClick={() => void action(key,`/api/admin/users/${encodeURIComponent(selectedUser.id)}/controls`,{[key]:!Boolean(selectedUser[key])},`${Boolean(selectedUser[key])?'Disable':'Enable'} ${label.toLowerCase()} for ${selectedUser.email}?`)}><span>{label}</span><span className={selectedUser[key]?'toggle on':'toggle'}>{selectedUser[key]?'Enabled':'Disabled'}</span></button>)}</div>
        <div className="adjust-box"><h3>Balance adjustment</h3><p>Only use for a verified accounting correction. This writes to the balance ledger.</p><div className="adjust-fields"><input type="number" step="0.01" placeholder="Amount (+ or −)" value={adjustment.amount} onChange={e=>setAdjustment(v=>({...v,amount:e.target.value}))}/><input placeholder="Reason / reference" value={adjustment.reason} onChange={e=>setAdjustment(v=>({...v,reason:e.target.value}))}/></div><button className="primary" disabled={!adjustment.amount||!adjustment.reason.trim()||users.source!=='postgres'} onClick={() => {const amount=Number(adjustment.amount);if(!Number.isFinite(amount)||amount===0)return;void action('balance',`/api/admin/users/${encodeURIComponent(selectedUser.id)}/balance-adjustment`,{amount,reason:adjustment.reason},`Apply ${money(amount)} balance adjustment to ${selectedUser.email}? This will be permanently recorded in the ledger.`).then(()=>setAdjustment({amount:'',reason:''}));}}>Submit adjustment</button></div>
      </section></div>}
    </div>
  );
}

function RecordList({ rows, primary, secondary, trailing, empty }: { rows: Row[]; primary: (r:Row)=>any; secondary:(r:Row)=>any; trailing:(r:Row)=>any; empty:string }) {
  return <div className="record-list">{rows.length===0 ? <p className="empty-inline">{empty}</p> : rows.map((r,i)=><div className="record-row" key={r.id||i}><div><b>{primary(r)||'—'}</b><small>{secondary(r)}</small></div><strong>{trailing(r)}</strong></div>)}</div>;
}
