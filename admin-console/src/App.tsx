import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import PaymentSettingsPanel from './PaymentSettingsPanel';
import GlobalPaymentCatalogPanel from './GlobalPaymentCatalogPanel';
import AiTraderAdminPanel from './AiTraderAdminPanel';
import {
  Activity, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronRight,
  CircleAlert, ClipboardList, CreditCard, LayoutDashboard, LockKeyhole,
  LogOut, RefreshCw, Search, ShieldCheck, Users, Wallet, XCircle, FileCheck, MessageCircle, Mail, Send, TrendingUp, KeyRound, Paperclip, Download, Mic, Bot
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

/**
 * Uploads a file with the administrator's token.
 *
 * Attachments are sent as the raw body so the server sniffs the real file type
 * instead of trusting the name. The optional message rides in a header.
 */
async function apiUpload(path: string, token: string, file: File, message = '') {
  const response = await fetch(API + path, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'X-File-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-Message': encodeURIComponent(message),
    },
    body: file,
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Upload failed (${response.status})`);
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
  /* Instant-transfer detail requests waiting for an operator to issue an account. */
  const [detailRequests, setDetailRequests] = useState<LoadState>(emptyState());
  const [detailDrafts, setDetailDrafts] = useState<Record<string, Row>>({});
  const [withdrawals, setWithdrawals] = useState<LoadState>(emptyState());
  const [activity, setActivity] = useState<LoadState>(emptyState());
  const [kyc, setKyc] = useState<LoadState>(emptyState());
  const [conversations, setConversations] = useState<LoadState>(emptyState());
  const [emailHistory, setEmailHistory] = useState<LoadState>(emptyState());
  const [trades, setTrades] = useState<LoadState>(emptyState());
  const [selectedConversation, setSelectedConversation] = useState<Row | null>(null);
  const [chatMessages, setChatMessages] = useState<Row[]>([]);
  const [chatReply, setChatReply] = useState('');
  const [emailDraft, setEmailDraft] = useState({ userId: '', email: '', subject: '', title: '', message: '' });
  const [riskDraft, setRiskDraft] = useState('NORMAL');
  const [statusDraft, setStatusDraft] = useState('Pending');
  const [sessionDraft, setSessionDraft] = useState('ACTIVE');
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

  const load = useCallback(async (authToken = token, quiet = false) => {
    if (!authToken) return;
    if (!quiet) { setLoading(true); setNotice(''); }
    const read = async (path: string, key: string): Promise<LoadState> => {
      try {
        const result = await api(path, authToken);
        return { data: Array.isArray(result[key]) ? result[key] : [], source: result.source || 'api', error: '' };
      } catch (error: any) {
        return { data: [], source: 'unavailable', error: error.message || 'Unable to load records' };
      }
    };
    const [u, f, w, a, k, chats, emails, tr, p, dr] = await Promise.all([
      read('/api/users', 'users'),
      read('/api/admin/funding/pending', 'deposits'),
      read('/api/admin/withdrawals/pending?includeApproved=1', 'withdrawals'),
      read('/api/admin/activity?limit=200', 'logs'),
      read('/api/kyc/list', 'submissions'),
      read('/api/admin/support/conversations', 'conversations'),
      read('/api/admin/email-history', 'emails'),
      read('/api/admin/trades', 'trades'),
      api('/api/admin/payment-methods', authToken).catch((error: any) => ({ success: false, error: error.message })),
      read('/api/admin/deposit-details/pending', 'requests')
    ]);
    setUsers(u); setFunding(f); setWithdrawals(w); setActivity(a); setKyc(k); setConversations(chats); setEmailHistory(emails); setTrades(tr);
    setDetailRequests(dr);
    if (p.success) { setMethods(p.methods || {}); setMethodSource(p.source || 'api'); }
    else { setMethods(null); setMethodSource('unavailable'); }
    if (!quiet) setLoading(false);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    api('/api/admin/session', token)
      .then(result => { setAdminEmail(result.admin?.email || 'Administrator'); void load(token); })
      .catch(() => logout());
  }, [token, load, logout]);

  // Keep customer registrations, KYC, funding and support inboxes current while the admin is signed in.
  useEffect(() => {
    if (!token) return;
    const timer = window.setInterval(() => void load(token, true), 12000);
    return () => window.clearInterval(timer);
  }, [token, load]);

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
        if (refreshed?.user) selectUser(refreshed.user);
      }
    } catch (error: any) { setNotice(error.message || 'Action failed'); }
    finally { setBusyAction(''); }
  };

  const creditFunding = (record: Row) => {
    const cryptoRecord = record.isCrypto === true || record.proofDetails?.paymentMethodType === 'crypto';
    const proof = record.proofDetails || {};
    const chain = record.chainVerification || {};
    const reference = String(proof.transactionReference || record.stripeRef || 'none supplied');
    const chainVerified = chain.status === 'verified'
      && String(chain.network || '') === String(proof.network || '')
      && String(chain.expectedAddress || '') === String(proof.recipient || '')
      && String(chain.to || '') === String(proof.recipient || '');
    let body: Row | undefined;
    let confirmation: string;
    if (cryptoRecord && !chainVerified) {
      const reason = window.prompt('Automated verification did not confirm this crypto payment. Open a trusted explorer and independently verify the exact asset, network, transaction, receiving address, and amount before proceeding. Enter a detailed reason (at least 20 characters) for this manual override:');
      if (!reason || reason.trim().length < 20) { setNotice('Manual crypto credit requires a detailed verification reason of at least 20 characters.'); return; }
      body = { manualCryptoOverride: true, manualOverrideReason: reason.trim().slice(0, 500) };
      confirmation = `MANUAL CRYPTO OVERRIDE\n\nCredit ${money(record.amount, record.currency)} to ${record.userEmail || 'the linked account'}?\nAsset: ${proof.asset || 'unknown'}\nNetwork: ${proof.network || 'unknown'}\nReceiving address: ${proof.recipient || 'unknown'}\nTransaction: ${reference}\nAutomated check: ${chain.status || 'unavailable'} — ${chain.detail || 'no chain result'}\n\nProceed only if you independently verified the exact transfer on a trusted explorer. Your reason will be stored in the immutable audit trail.`;
    } else if (cryptoRecord) {
      confirmation = `Credit ${money(record.amount, record.currency)} to ${record.userEmail || 'the linked account'}?\n\nAsset: ${proof.asset || 'unknown'}\nNetwork: ${proof.network}\nConfigured receiving address: ${proof.recipient}\nTransaction: ${reference}\nChain result: ${chain.detail || 'verified'}${chain.amount ? ` · on-chain amount ${chain.amount}` : ''}\n\nThe chain result does not establish the USD conversion or confirm the claimed amount. Independently check the amount and asset before crediting.`;
    } else {
      confirmation = `Have you independently verified that ${money(record.amount, record.currency)} was received for ${record.userEmail} via ${record.method}? Reference: ${reference}. This action will credit the account balance and create a ledger entry.`;
    }
    void action(record.id, `/api/admin/funding/${encodeURIComponent(record.id)}/credit`, body, confirmation);
  };

  const selectUser = (user: Row) => {
    setSelectedUser(user);
    setRiskDraft(String(user.risk_status || 'NORMAL'));
    setStatusDraft(String(user.status || 'Pending'));
    setSessionDraft(String(user.session_status || 'ACTIVE').toUpperCase());
    setNotesDraft(String(user.admin_notes || ''));
  };

  const openUser = async (userId: string) => {
    try {
      const result = await api(`/api/admin/users/${encodeURIComponent(userId)}`, token);
      if (result.user) selectUser(result.user);
      else setNotice('Customer account details are unavailable.');
    } catch (error: any) { setNotice(error.message || 'Customer account details are unavailable.'); }
  };

  const [chatFile, setChatFile] = useState<File | null>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);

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
    if (!selectedConversation || (!chatReply.trim() && !chatFile)) return;
    setBusyAction('chat-reply');
    try {
      const path = `/api/admin/support/conversations/${encodeURIComponent(selectedConversation.id)}/reply`;
      if (chatFile) {
        await apiUpload(path, token, chatFile, chatReply.trim());
      } else {
        await api(path, token, { method: 'POST', body: JSON.stringify({ message: chatReply.trim() }) });
      }
      setChatReply('');
      setChatFile(null);
      await openConversation(selectedConversation);
      setNotice('Reply saved to the customer conversation.');
    } catch (error: any) {
      setNotice(error.message || 'Reply could not be sent.');
    } finally { setBusyAction(''); }
  };

  /** Persists the structured payment form. The Funds page polls this same config. */
  const savePaymentSettings = async (updated: Row) => {
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) { setNotice('Payment settings are invalid.'); return; }
    setBusyAction('payment-settings');
    try {
      await api('/api/admin/payment-methods', token, { method: 'POST', body: JSON.stringify({ methods: updated }) });
      setMethods(updated);
      setNotice('Payment settings saved. The Funds page picks the change up within a few seconds.');
      await load(token, false);
    } catch (error: any) { setNotice(error.message || 'Payment settings could not be saved.'); }
    finally { setBusyAction(''); }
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
    { label: 'Withdrawal reviews', value: withdrawals.data.filter(r => String(r.status).toUpperCase() === 'PENDING_REVIEW').length, icon: ArrowUpFromLine },
    { label: 'Pending KYC', value: kyc.data.filter(r => ['pending','under review','under_review'].includes(String(r.status || '').toLowerCase())).length, icon: FileCheck },
    { label: 'Unread support chats', value: conversations.data.reduce((sum, r) => sum + Number(r.unread_admin || 0), 0), icon: MessageCircle },
    { label: 'Audit events', value: activity.data.length, icon: Activity }
  ];

  /* Command palette: jump to any workspace, or to the next item needing work. */
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(open => !open);
      }
      if (e.key === 'Escape') setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!token) return (
    <main className="login-shell">
      <form className="login-card" onSubmit={login}>
        <img src="/axi-email-logo-red.svg" alt="Axi" width={78} height={42} className="login-logo" />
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

  /*
   * Pending-work counts, computed once.
   *
   * These were previously recalculated inline inside the sidebar markup for
   * every render, and the same numbers were computed again for the overview
   * cards. One derivation keeps badges and alerts from ever disagreeing, and
   * gives the command bar something to point at.
   */
  const isPending = (v: unknown) => ['pending', 'under review', 'under_review'].includes(String(v || '').toLowerCase());
  const pending = {
    kyc: kyc.data.filter(r => isPending(r.status)).length,
    funding: funding.data.length,
    withdrawals: withdrawals.data.filter(r => String(r.status).toUpperCase() === 'PENDING_REVIEW').length,
    chat: conversations.data.reduce((sum, r) => sum + Number(r.unread_admin || 0), 0)
  };
  const badgeFor = (key: string): number =>
    key === 'kyc' ? pending.kyc
    : key === 'funding' ? pending.funding
    : key === 'withdrawals' ? pending.withdrawals
    : key === 'details' ? detailRequests.data.length
    : key === 'chat' ? pending.chat
    : 0;

  /* Everything needing a human, in the order it should be worked. Drives both
     the overview alert strip and the command palette. */
  const attention = [
    { key: 'kyc', label: 'identity verification', count: pending.kyc, verb: 'Review' },
    { key: 'funding', label: 'deposit', count: pending.funding, verb: 'Process' },
    { key: 'withdrawals', label: 'withdrawal', count: pending.withdrawals, verb: 'Approve' },
    { key: 'chat', label: 'support message', count: pending.chat, verb: 'Reply to' }
  ].filter(a => a.count > 0);


  const nav = [
    ['overview', 'Overview', LayoutDashboard],
    ['accounts', 'Accounts', Users],
    ['kyc', 'KYC review', FileCheck],
    ['funding', 'Funding queue', ArrowDownToLine],
    ['details', 'Transfer details', KeyRound],
    ['withdrawals', 'Withdrawals', ArrowUpFromLine],
    ['trades', 'Trading book', TrendingUp],
    ['chat', 'Live chat', MessageCircle],
    ['email', 'Email centre', Mail],
    ['activity', 'Audit activity', ClipboardList],
    ['payments', 'Payment setup', CreditCard],
    ['ai-trader', 'AI Trader', Bot]
  ] as const;

  const paletteItems = [
    ...nav.map(([key, label]) => ({ id: key, label, hint: badgeFor(key) ? `${badgeFor(key)} waiting` : 'Workspace' })),
    ...attention.map(a => ({ id: a.key, label: `${a.verb} ${a.count} ${a.label}${a.count === 1 ? '' : 's'}`, hint: 'Needs action' }))
  ].filter(item => item.label.toLowerCase().includes(paletteQuery.toLowerCase()));

  const sourceNotice = (s: LoadState) => s.source === 'fallback'
    ? <div className="error-box compact"><CircleAlert size={15} />Fallback storage detected. Financial and account-changing actions are disabled for this dataset.</div>
    : s.error ? <div className="error-box compact"><CircleAlert size={15} />{s.error}</div> : null;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand"><img src="/axi-email-logo-white.svg" alt="Axi" width={54} height={29} className="side-logo" /><div><b>CONTROL</b><small>Independent admin console</small></div></div>
        <div className="side-label">WORKSPACE</div>
        <nav>{nav.map(([key, label, Icon]) => {
          const count = badgeFor(key);
          return <button key={key} className={active === key ? 'nav-item active' : 'nav-item'} onClick={() => setActive(key)} aria-current={active === key ? 'page' : undefined}>
            <Icon size={17}/><span>{label}</span>
            {count > 0 && <i aria-label={`${count} waiting`}>{count > 99 ? '99+' : count}</i>}
          </button>;
        })}</nav>
        <div className="sidebar-bottom"><div className="secure-line"><span className="pulse-dot"/><span>Authenticated session</span></div><small>{adminEmail}</small><button className="logout" onClick={logout}><LogOut size={16}/> Sign out</button></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div><p className="eyebrow">AXI INTERNATIONAL / ADMINISTRATION</p><h1>{nav.find(n => n[0] === active)?.[1]}</h1></div>
          <div className="top-actions">
            <button className="command-trigger" onClick={() => setPaletteOpen(true)} aria-label="Search workspaces and pending work">
              <Search size={14} /><span>Search or jump to…</span><kbd>⌘K</kbd>
            </button>
            <span className="admin-chip"><span className="pulse-dot"/>{adminEmail}</span><button className="icon-button" onClick={() => void load()} disabled={loading} aria-label="Refresh"><RefreshCw size={17} className={loading ? 'spin' : ''}/></button></div>
        </header>

        {notice && <div className="notice"><CheckCircle2 size={16}/>{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}

        {/*
          Attention strip: what actually needs doing, with a one-click jump.
          This is the difference between a console you read and one you operate —
          instead of hunting through nine workspaces to find the work, the work
          announces itself and takes you there.
        */}
        {attention.length > 0 && (
          <div className="attention-strip" role="status">
            <span className="attention-lead"><CircleAlert size={15}/>Needs attention</span>
            {attention.map(a => (
              <button key={a.key} className="attention-chip" onClick={() => setActive(a.key)}>
                <b>{a.count}</b> {a.label}{a.count === 1 ? '' : 's'}
                <ChevronRight size={13}/>
              </button>
            ))}
          </div>
        )}

        {active === 'overview' && <section className="content">
          <div className="page-intro"><div><h2>Operations overview</h2><p>Live records returned by the AXI backend. No sample records are inserted.</p></div><span className="data-source"><span className="pulse-dot"/>Server data</span></div>
          <div className="stat-grid">{stats.map(({label,value,icon:Icon}) => <article className="stat-card" key={label}><div className="stat-icon"><Icon size={18}/></div><p>{label}</p><strong>{value}</strong></article>)}</div>
          <div className="two-col">
            <article className="panel"><div className="panel-head"><div><h3>Funding awaiting review</h3><p>Server-side payment records only</p></div><button className="text-button" onClick={() => setActive('funding')}>Open queue <ChevronRight size={15}/></button></div>{sourceNotice(funding)}<RecordList rows={funding.data.slice(0,5)} primary={r => r.userEmail} secondary={r => `${r.method || 'Funding'} · ${date(r.receivedAt || r.created_at)}`} trailing={r => money(r.amount,r.currency)} empty="No pending funding records." /></article>
            <article className="panel"><div className="panel-head"><div><h3>Withdrawal reviews</h3><p>Requests awaiting administrator review</p></div><button className="text-button" onClick={() => setActive('withdrawals')}>Open queue <ChevronRight size={15}/></button></div>{sourceNotice(withdrawals)}<RecordList rows={withdrawals.data.filter(r => String(r.status).toUpperCase() === 'PENDING_REVIEW').slice(0,5)} primary={r => r.user_email} secondary={r => `${r.method || 'Withdrawal'} · ${date(r.created_at)}`} trailing={r => money(r.amount,r.currency)} empty="No withdrawal reviews." /></article>
          </div>
          <article className="panel"><div className="panel-head"><div><h3>Recent registrations</h3><p>New customer accounts from the PostgreSQL register</p></div><button className="text-button" onClick={() => setActive('accounts')}>All accounts <ChevronRight size={15}/></button></div>
            <div className="record-list">{users.data.slice(0,8).map(u=><div className="record-row" key={u.id}><div><b>{u.name || 'New customer'}</b><small>{u.email} · {date(u.registered_at)}</small></div><button className="row-button" onClick={()=>void openUser(String(u.id))}>Manage</button></div>)}{users.data.length===0&&<p className="empty-inline">{users.error || 'No registered accounts returned.'}</p>}</div></article>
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
          <div className="table-wrap"><table><thead><tr><th>Reference</th><th>Client</th><th>Method</th><th>Amount</th><th>Payment evidence</th><th>Received</th><th>Actions</th></tr></thead><tbody>
            {funding.data.map(r => {
              const proof = r.proofDetails || {};
              const chain = r.chainVerification || {};
              const cryptoRecord = r.isCrypto === true || proof.paymentMethodType === 'crypto';
              const chainVerified = chain.status === 'verified'
                && String(chain.network || '') === String(proof.network || '')
                && String(chain.expectedAddress || '') === String(proof.recipient || '')
                && String(chain.to || '') === String(proof.recipient || '');
              return <tr key={r.id}>
                <td className="mono">{r.id}</td>
                <td>{r.userEmail || 'Unmatched account'}</td>
                <td>{r.method || '—'}</td>
                <td>{money(r.amount, r.currency)}</td>
                <td>
                  {proof.transactionReference || r.stripeRef || 'No transfer reference supplied'}
                  <small>{[proof.senderName, proof.network, proof.receiptFileName].filter(Boolean).join(' · ') || 'Check the receiving account/provider independently before crediting.'}</small>
                  {cryptoRecord && <small className="chain-warn"><b>Crypto review:</b> confirm the asset, network, exact receiving address and amount independently. A transaction ID or successful chain lookup alone does not prove the USD amount.</small>}
                  {cryptoRecord && <small><b>Configured destination:</b> {proof.recipient || 'missing'} · {proof.asset || 'asset unavailable'} / {proof.network || 'network unavailable'}</small>}
                  {r.chainVerification && <small className={chain.status === 'verified' ? 'chain-ok' : chain.status === 'failed' ? 'chain-bad' : 'chain-warn'}><b>On-chain: {chain.status}</b> — {chain.detail}{chain.amount ? ` · on-chain amount ${chain.amount}` : ''}{chain.to ? ` · destination ${String(chain.to)}` : ''}</small>}
                  {cryptoRecord && !chainVerified && <small className="chain-bad"><b>Credit blocked by default.</b> Use the manual override only after independent verification; a detailed reason is required and audited.</small>}
                  {proof.notes && <small>{proof.notes}</small>}
                  {proof.receiptDataUrl && <small><button type="button" className="text-link" onClick={() => window.open(String(proof.receiptDataUrl), '_blank', 'noopener,noreferrer')}>Open uploaded receipt</button></small>}
                </td>
                <td>{date(r.receivedAt || r.created_at)}</td>
                <td className="actions">
                  <button className="approve" disabled={funding.source !== 'postgres' || busyAction === r.id} onClick={() => creditFunding(r)}>
                    {cryptoRecord && !chainVerified ? 'Manual credit override' : 'Credit after verification'}
                  </button>
                  <button className="reject" disabled={funding.source !== 'postgres' || busyAction === r.id} onClick={() => { const reason = window.prompt('Reason for rejecting this funding record:'); if (reason?.trim()) void action(r.id, `/api/admin/funding/${encodeURIComponent(r.id)}/reject`, { reason }, `Reject funding record ${r.id}?`); }}>Reject</button>
                </td>
              </tr>;
            })}
            {funding.data.length===0 && <tr><td colSpan={7} className="empty-cell">{funding.error || 'No pending funding records.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {/*
          Instant-transfer details. The customer asks, an operator issues a real
          receiving account with an expiry, and the customer's page picks it up on
          its next poll. Details are never invented here: an operator types what
          the rail actually gave them.
        */}
        {active === 'details' && <section className="content">
          <div className="page-intro"><div><h2>Transfer details</h2><p>Issue the receiving account for a customer's instant-transfer deposit. Details expire, so an old account is never shown as current.</p></div><span className={detailRequests.source === 'postgres' ? 'source-good' : 'source-warn'}>{detailRequests.source}</span></div>
          {sourceNotice(detailRequests)}
          <div className="table-wrap"><table><thead><tr><th>Request</th><th>Client</th><th>Method</th><th>Receiving account</th><th>Requested</th><th>Actions</th></tr></thead><tbody>
            {detailRequests.data.map(r => {
              const draft = detailDrafts[r.id] || {};
              const set = (k: string, v: string) => setDetailDrafts(d => ({ ...d, [r.id]: { ...d[r.id], [k]: v } }));
              return <tr key={r.id}>
                <td className="mono">{r.id}</td>
                <td>{r.userEmail || '—'}</td>
                <td>{r.methodLabel || r.methodKey}</td>
                <td>
                  <div className="detail-form">
                    <input placeholder="Account name" value={draft.accountName || ''} onChange={e => set('accountName', e.target.value)} />
                    <input placeholder="Account / handle (required)" value={draft.accountOrHandle || ''} onChange={e => set('accountOrHandle', e.target.value)} />
                    <input placeholder="Bank or provider" value={draft.bankName || ''} onChange={e => set('bankName', e.target.value)} />
                    <input placeholder="Transfer reference" value={draft.reference || ''} onChange={e => set('reference', e.target.value)} />
                  </div>
                </td>
                <td>{date(r.requestedAt)}</td>
                <td className="actions">
                  <button className="approve" disabled={busyAction === r.id} onClick={() => void action(r.id, `/api/admin/deposit-details/${encodeURIComponent(r.id)}/issue`, { details: detailDrafts[r.id] || {}, ttlMinutes: 120 }, `Issue these details to ${r.userEmail}? They will expire in 120 minutes.`)}>Issue details</button>
                  <button className="reject" disabled={busyAction === r.id} onClick={() => { const reason = window.prompt('Reason for declining this request:'); if (reason?.trim()) void action(r.id, `/api/admin/deposit-details/${encodeURIComponent(r.id)}/decline`, { reason }, `Decline the request from ${r.userEmail}?`); }}>Decline</button>
                </td>
              </tr>;
            })}
            {detailRequests.data.length === 0 && <tr><td colSpan={6} className="empty-cell">{detailRequests.error || 'No customer is waiting for transfer details.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'withdrawals' && <section className="content">
          <div className="page-intro"><div><h2>Withdrawal requests</h2><p>Review requests, then send approved payouts through your bank or wallet. Once sent, mark each payout as paid with its payment reference.</p></div><span className="source-good">{withdrawals.source}</span></div>
          {sourceNotice(withdrawals)}
          <div className="table-wrap"><table><thead><tr><th>Request</th><th>Client</th><th>Method</th><th>Amount</th><th>Destination details</th><th>Status</th><th>Decision</th></tr></thead><tbody>
            {withdrawals.data.map(r => {
              const d = r.destination && typeof r.destination === 'object' ? r.destination : {};
              const destLines = [
                d.address, d.memo ? `Memo/tag: ${d.memo}` : '',
                d.bankName, d.accountName, d.accountNumber, d.swift ? `SWIFT: ${d.swift}` : '',
                d.walletEmail,
              ].filter(Boolean);
              const pending = String(r.status || 'PENDING_REVIEW').toUpperCase() === 'PENDING_REVIEW';
              return <tr key={r.id}>
                <td className="mono">{r.id}<small>{date(r.created_at)}</small></td>
                <td>{r.user_email}</td>
                <td>{r.method}</td>
                <td>{money(r.amount,r.currency)}</td>
                <td className="mono">{destLines.length ? destLines.map((line, i) => <div key={i}>{line}</div>) : 'No destination given'}</td>
                <td>
                  <span className={`status ${stateClass(r.status)}`}>{String(r.status || 'PENDING_REVIEW').replace(/_/g,' ')}</span>
                  {r.kyc_status && <small>KYC: {String(r.kyc_status).replace(/_/g,' ')}</small>}
                  {r.rejection_reason && <small>{r.rejection_reason}</small>}
                </td>
                <td className="actions">
                  {pending ? <>
                    <button className="approve" disabled={withdrawals.source!=='postgres'||busyAction===r.id} onClick={() => void action(r.id,`/api/admin/withdrawals/${encodeURIComponent(r.id)}/approve`,{},`Approve withdrawal ${r.id} for ${money(r.amount,r.currency)} to ${r.user_email}? The amount is already on hold; approving tells the client to expect the payout but does not send funds.`)}>Approve</button>
                    <button className="reject" disabled={withdrawals.source!=='postgres'||busyAction===r.id} onClick={() => {const reason=window.prompt('Reason for declining this withdrawal (shown to the client and returned to their balance):');if(reason?.trim())void action(r.id,`/api/admin/withdrawals/${encodeURIComponent(r.id)}/reject`,{reason},`Decline withdrawal ${r.id} and return ${money(r.amount,r.currency)} to ${r.user_email}'s balance?`)}}>Decline</button>
                  </> : String(r.status || '').toUpperCase() === 'APPROVED' ? <>
                    <button className="row-button" disabled={withdrawals.source!=='postgres'||busyAction===r.id} onClick={() => {const ref=window.prompt('Payment reference for this payout (bank/chain reference):');if(ref?.trim())void action(r.id,`/api/admin/withdrawals/${encodeURIComponent(r.id)}/paid`,{paymentReference:ref.trim()},`Confirm the payout of withdrawal ${r.id} has left the account?`)}}>Mark paid</button>
                  </> : <span className="muted">Closed</span>}
                </td>
              </tr>;
            })}
            {withdrawals.data.length===0 && <tr><td colSpan={7} className="empty-cell">{withdrawals.error || 'No pending withdrawal requests.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'trades' && <section className="content">
          <div className="page-intro"><div><h2>Trading book</h2><p>Every position opened against the live market feed, newest first.</p></div><span className={trades.source==='postgres'?'source-good':'source-warn'}>{trades.source}</span></div>
          {sourceNotice(trades)}
          <div className="table-wrap"><table>
            <thead><tr><th>Position</th><th>Customer</th><th>Instrument</th><th>Direction</th><th>Volume</th><th>Open</th><th>Close</th><th>P&amp;L</th><th>Status</th></tr></thead>
            <tbody>
              {trades.data.map(r => <tr key={r.id}>
                <td className="mono">{r.id}<small>{date(r.opened_at)}</small></td>
                <td>{r.user_name || r.userEmail}<small>{r.user_email}</small></td>
                <td><b>{r.symbol}</b><small>1:{r.leverage}</small></td>
                <td><span className={r.side==='BUY'?'status success':'status danger'}>{r.side}</span></td>
                <td>{Number(r.volume)} lots</td>
                <td>{Number(r.open_price).toFixed(5)}</td>
                <td>{r.close_price===null||r.close_price===undefined?'—':Number(r.close_price).toFixed(5)}</td>
                <td>{r.realized_pnl===null||r.realized_pnl===undefined?<span className="muted">Open</span>:<b style={{color:Number(r.realized_pnl)>=0?'#7fe0a8':'#ff929d'}}>{money(r.realized_pnl)}</b>}</td>
                <td><span className="status">{r.status}</span></td>
              </tr>)}
              {trades.data.length===0 && <tr><td colSpan={9} className="empty-cell">{trades.error || 'No positions have been traded yet.'}</td></tr>}
            </tbody>
          </table></div>
        </section>}

        {active === 'kyc' && <section className="content">
          <div className="page-intro"><div><h2>Identity verification review</h2><p>Review customer submissions and documents stored in private PostgreSQL storage.</p></div><span className={kyc.source==='postgres'?'source-good':'source-warn'}>{kyc.source}</span></div>
          {sourceNotice(kyc)}
          <div className="table-wrap"><table><thead><tr><th>Applicant</th><th>Customer</th><th>Document details</th><th>Submitted</th><th>Status</th><th>Documents</th><th>Decision</th></tr></thead><tbody>
            {kyc.data.map(r => <tr key={r.id}><td><b>{r.fullName || r.name || '—'}</b><small>{r.country || r.userEmail}</small></td><td>{r.userEmail || '—'}<small className="mono">{r.userId}</small></td><td>{r.type || r.docType || r.idType || 'Identity verification'}<small>{r.idNumber || r.documentNumber || ''}</small></td><td>{date(r.createdAt || r.created_at)}</td><td><span className={`status ${stateClass(r.status)}`}>{r.status || 'Pending'}</span></td><td>{(Array.isArray(r.documents)?r.documents:[]).map((d:Row,i:number)=><button key={d.fileId||d.id||i} className="text-button" onClick={()=>void openKycDocument(String(d.fileId||d.id||''))} disabled={!d.fileId&&!d.id}>Open {d.fileName||d.name||d.kind||`file ${i+1}`}</button>)}</td><td className="actions">{['pending','under review','under_review'].includes(String(r.status || '').toLowerCase())?<><button className="approve" disabled={kyc.source!=='postgres'||busyAction===String(r.id)} onClick={()=>void action(String(r.id),'/api/kyc/approve',{id:r.id},`Approve KYC for ${r.userEmail || r.fullName || 'this customer'}?`)}>Approve</button><button className="reject" disabled={kyc.source!=='postgres'||busyAction===String(r.id)} onClick={()=>{const reason=window.prompt('Reason for rejecting this KYC submission:');if(reason?.trim())void action(String(r.id),'/api/kyc/reject',{id:r.id,reason},`Reject KYC for ${r.userEmail || 'this customer'}?`)}}>Reject</button></>:<span className="muted">Reviewed</span>}</td></tr>)}
            {kyc.data.length===0 && <tr><td colSpan={7} className="empty-cell">{kyc.error || 'No KYC submissions are recorded.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'chat' && <section className="content">
          <div className="page-intro"><div><h2>Customer live chat</h2><p>Authenticated conversations saved in PostgreSQL. Screenshots, files and audio clips are delivered to this inbox; replies reach the customer's signed-in support widget.</p></div><span className={conversations.source==='postgres'?'source-good':'source-warn'}>{conversations.source}</span></div>
          {sourceNotice(conversations)}
          <div className="two-col">
            <article className="panel"><div className="panel-head"><div><h3>Inbox</h3><p>{conversations.data.filter(r=>Number(r.unread_admin)>0).length} conversations with unread customer messages</p></div></div>
              <div className="record-list">{conversations.data.map(r=><button type="button" key={r.id} className="record-row inbox-row" onClick={()=>void openConversation(r)}><div><b>{r.user_name || r.user_email}</b><small>{r.user_email} · {date(r.last_message_at)}</small><small>{String(r.last_message || (r.has_attachments ? 'Attachment shared' : 'No message')).slice(0,100)}</small></div><strong>{Number(r.unread_admin)>0?<span className="status warning">{r.unread_admin} new</span>:<span className={`status ${stateClass(r.status)}`}>{r.status}</span>}</strong></button>)}
              {conversations.data.length===0 && <p className="empty-inline">{conversations.error || 'No customer conversations yet.'}</p>}</div>
            </article>
            <article className="panel"><div className="panel-head"><div><h3>{selectedConversation ? (selectedConversation.user_name || selectedConversation.user_email) : 'Conversation'}</h3><p>{selectedConversation ? selectedConversation.user_email : 'Select a conversation from the inbox.'}</p></div>
              {selectedConversation && <button className="text-button" onClick={()=>void action('chat-status',`/api/admin/support/conversations/${encodeURIComponent(selectedConversation.id)}/status`,{status:selectedConversation.status==='OPEN'?'CLOSED':'OPEN'},`${selectedConversation.status==='OPEN'?'Close':'Reopen'} this support conversation?`)}>{selectedConversation.status==='OPEN'?'Close chat':'Reopen chat'}</button>}
            </div>
            {selectedConversation ? <>
              <div className="chat-message-list">{chatMessages.map(m=><div key={m.id} className={m.sender_role==='ADMIN'?'chat-message-wrap admin':'chat-message-wrap customer'}><div className={m.sender_role==='ADMIN'?'chat-bubble admin':'chat-bubble customer'}><b >{m.sender_role==='ADMIN'?'AXI Support':m.sender_email || 'Customer'}</b>{m.body ? <p >{m.body}</p> : null}
                  {(Array.isArray(m.attachments) ? m.attachments : []).map((att: any) => (
                    <SupportAttachment key={att.id} attachment={att} token={token} />
                  ))}
                  <small>{date(m.created_at)}</small></div></div>)}
                {chatMessages.length===0 && <p className="empty-inline">No messages in this conversation.</p>}</div>
              <div className="border-t pt-3">
                {chatFile && (
                  <div className="chat-attachment-pending"><Paperclip size={13}/> <span>{chatFile.name}</span><button type="button" onClick={()=>setChatFile(null)}>×</button></div>
                )}
                <textarea rows={3} value={chatReply} onChange={e=>setChatReply(e.target.value)} placeholder="Write a reply to this customer…" className="form-textarea"/>
                <input ref={chatFileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,audio/*,.pdf,.txt,.csv,.md,.zip,.doc,.docx,.xls,.xlsx" className="hidden" style={{display:'none'}} onChange={(e)=>{const f=e.target.files?.[0]||null;if(f&&f.size>5*1024*1024){setNotice('Attachments must be 5 MB or smaller.');e.target.value='';return;}if(f&&f.size===0){setNotice('Empty files cannot be attached.');e.target.value='';return;}setChatFile(f);e.target.value='';}}/>
                <div className="inline-actions">
                  <button type="button" className="row-button" onClick={()=>chatFileRef.current?.click()}><Paperclip size={14}/> Attach screenshot, file or audio</button>
                  <button className="primary" disabled={(!chatReply.trim()&&!chatFile)||busyAction==='chat-reply'||selectedConversation.status!=='OPEN'} onClick={()=>void sendChatReply()}><Send size={14}/> Send reply</button>
                </div>
              </div>
            </>:<div className="empty-panel">Select a customer conversation to read and reply.</div>}
            </article>
          </div>
        </section>}

        {active === 'email' && <section className="content">
          <div className="page-intro"><div><h2>Branded email centre</h2><p>Send one-to-one Axi Trades messages using the configured SMTP service and branded email template.</p></div><span className="data-source">Server delivery</span></div>
          <article className="panel">
            <div className="panel-head"><div><h3>Compose email</h3><p>Delivery is recorded in the administrator email history.</p></div></div>
            <div className="form-grid">
              <label>Registered customer<select value={emailDraft.userId} onChange={e=>{const u=users.data.find(x=>String(x.id)===e.target.value);setEmailDraft(v=>({...v,userId:e.target.value,email:u?.email||''}));}}><option value="">Enter an email address instead</option>{users.data.map(u=><option key={u.id} value={u.id}>{u.name||u.email} · {u.email}</option>)}</select></label>
              <label>Recipient email<input type="email" value={emailDraft.email} disabled={!!emailDraft.userId} onChange={e=>setEmailDraft(v=>({...v,email:e.target.value}))} placeholder="client@example.com"/></label>
              <label>Subject<input value={emailDraft.subject} onChange={e=>setEmailDraft(v=>({...v,subject:e.target.value}))} maxLength={180} placeholder="Account update"/></label>
              <label>Email heading<input value={emailDraft.title} onChange={e=>setEmailDraft(v=>({...v,title:e.target.value}))} maxLength={140} placeholder="A message from Axi Trades"/></label>
            </div>
            <label className="form-field full-span">Message<textarea rows={7} value={emailDraft.message} onChange={e=>setEmailDraft(v=>({...v,message:e.target.value}))} maxLength={8000} placeholder="Write the message to the customer…"/></label>
            <button className="primary" disabled={busyAction==='email-send'||!emailDraft.subject.trim()||!emailDraft.message.trim()||(!emailDraft.userId&&!emailDraft.email.trim())} onClick={()=>void sendBrandedEmail()}><Send size={14}/>{busyAction==='email-send'?'Sending…':'Send branded email'}</button>
          </article>
          <article className="panel"><div className="panel-head"><div><h3>Recent email activity</h3><p>Delivery attempts recorded by the server</p></div></div>
            <div className="table-wrap"><table><thead><tr><th>Recipient</th><th>Subject</th><th>Status</th><th>Sent by</th><th>Date</th></tr></thead><tbody>
              {emailHistory.data.map(r=><tr key={r.id}><td>{r.recipient_email}</td><td>{r.subject}</td><td><span className={`status ${stateClass(r.status)}`}>{r.status}</span>{r.error_message&&<small>{r.error_message}</small>}</td><td>{r.sent_by}</td><td>{date(r.created_at)}</td></tr>)}
              {emailHistory.data.length===0&&<tr><td colSpan={5} className="empty-cell">{emailHistory.error||'No email activity recorded.'}</td></tr>}
            </tbody></table></div>
          </article>
        </section>}

        {active === 'activity' && <section className="content">
          <div className="page-intro"><div><h2>Audit activity</h2><p>Chronological server-side audit records. Missing persistence is shown as unavailable.</p></div><span className={activity.source==='postgres'?'source-good':'source-warn'}>{activity.source}</span></div>
          {sourceNotice(activity)}
          <div className="table-wrap"><table><thead><tr><th>Event</th><th>Actor</th><th>Target</th><th>Time</th><th>Metadata</th></tr></thead><tbody>
            {activity.data.map(r => <tr key={r.id}><td><b>{r.action}</b></td><td>{r.actor}</td><td>{r.target_email || r.target_user_id || 'System'}</td><td>{date(r.created_at)}</td><td><code>{JSON.stringify(r.metadata || {})}</code></td></tr>)}
            {activity.data.length===0 && <tr><td colSpan={5} className="empty-cell">{activity.error || 'No audit activity returned.'}</td></tr>}
          </tbody></table></div>
        </section>}

        {active === 'ai-trader' && <section className="content">
          <AiTraderAdminPanel token={token} />
        </section>}

        {active === 'payments' && <section className="content">
          <div className="page-intro"><div><h2>Payment and platform settings</h2><p>Manage deposit destinations, crypto networks, payment availability, KYC requirements and payment maintenance mode.</p></div><span className={methodSource==='postgres'?'source-good':'source-warn'}>{methodSource}</span></div>
          {methodSource!=='postgres' && <div className="error-box compact">PostgreSQL settings are unavailable. Editing is disabled to prevent unsaved or fallback configuration.</div>}
          {methods
            ? <>
                <GlobalPaymentCatalogPanel methods={methods} source={methodSource} busy={busyAction==='payment-settings'} onSave={savePaymentSettings} />
                <PaymentSettingsPanel methods={methods} source={methodSource} busy={busyAction==='payment-settings'} onSave={savePaymentSettings} />
              </>
            : <div className="empty-panel">Payment configuration is unavailable from the backend.</div>}
        </section>}

        <footer className="footer-note"><LockKeyhole size={14}/> Privileged operations are validated by the AXI backend. Every balance or account-control change requires a separate administrator action.</footer>
      </main>

      {selectedUser && <div className="modal-backdrop" onClick={() => setSelectedUser(null)}><section className="user-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head"><div><p className="eyebrow">ACCOUNT CONTROL</p><h2>{selectedUser.name || selectedUser.email}</h2><p>{selectedUser.email}</p></div><button className="icon-button" onClick={() => setSelectedUser(null)}>×</button></div>
        <div className="detail-grid"><span>Account ID</span><b>{selectedUser.id}</b><span>Balance</span><b>{money(selectedUser.balance)}</b><span>KYC</span><b>{selectedUser.kyc_status || selectedUser.kycStatus || 'Unknown'}</b><span>Account status</span><b>{selectedUser.status || 'Unknown'}</b></div>
        <div className="inline-actions"><button className="text-button" onClick={()=>prepareUserEmail(selectedUser)}><Mail size={14}/> Email customer</button><button className="text-button" onClick={()=>{setSelectedUser(null);setActive('kyc');}}><FileCheck size={14}/> Open KYC review</button></div>
        <div className="adjust-box">
          <h3>Account-wide controls</h3>
          <p>Changes are enforced by the AXI backend and recorded in the audit log.</p>
          <div className="control-fields">
            <label className="form-field">Account status<select value={statusDraft} onChange={e=>setStatusDraft(e.target.value)}><option>Pending</option><option>Active</option><option>Suspended</option><option>Frozen</option><option>Closed</option></select></label>
            <label className="form-field">Risk status<select value={riskDraft} onChange={e=>setRiskDraft(e.target.value)}><option value="NORMAL">Normal</option><option value="REVIEW">Under review</option><option value="RESTRICTED">Restricted</option><option value="HIGH">High risk</option></select></label>
            <label className="form-field">Session status<select value={sessionDraft} onChange={e=>setSessionDraft(e.target.value)}><option value="ACTIVE">Active sessions</option><option value="REVOKED">Revoke all sessions</option></select></label>
          </div>
          <label className="form-field">Administrator notes<textarea rows={3} value={notesDraft} onChange={e=>setNotesDraft(e.target.value)} placeholder="Internal account notes…"/></label>
          <button className="primary" onClick={()=>void action('account-controls',`/api/admin/users/${encodeURIComponent(selectedUser.id)}/controls`,{status:statusDraft,risk_status:riskDraft,session_status:sessionDraft,admin_notes:notesDraft},`Save account status, risk and administrator notes for ${selectedUser.email}?`)}>Save account controls</button>
        </div>
        <div className="control-list">{[['allow_login','Login access'],['allow_trading','Trading access'],['allow_deposits','Deposits'],['allow_withdrawals','Withdrawals']].map(([key,label])=><button key={key} className="control-row" onClick={() => void action(key,`/api/admin/users/${encodeURIComponent(selectedUser.id)}/controls`,{[key]:!Boolean(selectedUser[key])},`${Boolean(selectedUser[key])?'Disable':'Enable'} ${label.toLowerCase()} for ${selectedUser.email}?`)}><span>{label}</span><span className={selectedUser[key]?'toggle on':'toggle'}>{selectedUser[key]?'Enabled':'Disabled'}</span></button>)}</div>
        <div className="adjust-box"><h3>Balance adjustment</h3><p>Only use for a verified accounting correction. This writes to the balance ledger.</p><div className="adjust-fields"><input type="number" step="0.01" placeholder="Amount (+ or −)" value={adjustment.amount} onChange={e=>setAdjustment(v=>({...v,amount:e.target.value}))}/><input placeholder="Reason / reference" value={adjustment.reason} onChange={e=>setAdjustment(v=>({...v,reason:e.target.value}))}/></div><button className="primary" disabled={!adjustment.amount||!adjustment.reason.trim()||users.source!=='postgres'} onClick={() => {const amount=Number(adjustment.amount);if(!Number.isFinite(amount)||amount===0)return;void action('balance',`/api/admin/users/${encodeURIComponent(selectedUser.id)}/balance-adjustment`,{amount,reason:adjustment.reason},`Apply ${money(amount)} balance adjustment to ${selectedUser.email}? This will be permanently recorded in the ledger.`).then(()=>setAdjustment({amount:'',reason:''}));}}>Submit adjustment</button></div>
      </section></div>}

      {paletteOpen && (
        <div className="command-backdrop" onClick={() => setPaletteOpen(false)}>
          <div className="command-panel" role="dialog" aria-modal="true" aria-label="Command palette" onClick={e => e.stopPropagation()}>
            <div className="command-input">
              <Search size={16} />
              <input autoFocus value={paletteQuery} onChange={e => setPaletteQuery(e.target.value)}
                placeholder="Go to a workspace, or jump to pending work…"
                aria-label="Search workspaces and pending work" />
              <kbd>esc</kbd>
            </div>
            <div className="command-list">
              {paletteItems.length === 0 && <p className="empty-inline">Nothing matches “{paletteQuery}”.</p>}
              {paletteItems.map(item => (
                <button key={item.label} className="command-item" onClick={() => { setActive(item.id); setPaletteOpen(false); setPaletteQuery(''); }}>
                  <span>{item.label}</span>
                  <small>{item.hint}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Attachment viewer for the admin console.
 *
 * Admin routes authenticate with a Bearer token, which an <img src> or
 * <audio src> cannot send on its own. Fetch the bytes with the token, hand the
 * browser a blob URL, and revoke it when the message unmounts.
 */
function SupportAttachment({ attachment, token }: { attachment: Row; token: string }) {
  const id = String(attachment.id || '');
  const kind = String(attachment.kind || 'file');
  const fileName = String(attachment.fileName || 'attachment');
  const size = Number(attachment.size || 0);
  const [objectUrl, setObjectUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!id || !token) return;
    let cancelled = false;
    let created = '';
    (async () => {
      try {
        const response = await fetch(API + `/api/admin/support/attachments/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store'
        });
        if (!response.ok) throw new Error(`Attachment request failed (${response.status})`);
        const blob = await response.blob();
        created = URL.createObjectURL(blob);
        if (!cancelled) setObjectUrl(created);
        else URL.revokeObjectURL(created);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; if (created) URL.revokeObjectURL(created); };
  }, [id, token]);

  if (failed) return <span className="chat-attachment-file"><Download size={13}/> {fileName} · unavailable</span>;
  if (!objectUrl) return <span className="chat-attachment-file"><Paperclip size={13}/> {fileName} · loading…</span>;

  if (kind === 'image') {
    return (
      <a href={objectUrl} target="_blank" rel="noopener noreferrer" className="chat-attachment">
        <img src={objectUrl} alt={fileName} className="chat-attachment-image" loading="lazy" />
      </a>
    );
  }
  if (kind === 'audio') {
    return (
      <span className="chat-attachment-file">
        <Mic size={13}/> {fileName}
        <audio src={objectUrl} controls preload="none" className="chat-attachment-audio" />
      </span>
    );
  }
  return (
    <a href={objectUrl} download={fileName} className="chat-attachment">
      <span className="chat-attachment-file"><Download size={13}/> {fileName} · {(size / 1024).toFixed(0)} KB</span>
    </a>
  );
}

function RecordList({ rows, primary, secondary, trailing, empty }: { rows: Row[]; primary: (r:Row)=>any; secondary:(r:Row)=>any; trailing:(r:Row)=>any; empty:string }) {
  return <div className="record-list">{rows.length===0 ? <p className="empty-inline">{empty}</p> : rows.map((r,i)=><div className="record-row" key={r.id||i}><div><b>{primary(r)||'—'}</b><small>{secondary(r)}</small></div><strong>{trailing(r)}</strong></div>)}</div>;
}
