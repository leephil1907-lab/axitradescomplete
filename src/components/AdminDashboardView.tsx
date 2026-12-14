import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { adminAuthHeaders } from '../utils/authHeaders';
import AdminFundingQueue from './AdminFundingQueue';
import { Users, Mail, DollarSign, Shield, Settings, Send, Eye, Edit, Search, Clock, X, BarChart3, Activity, Globe, RefreshCw, UserPlus, Check } from 'lucide-react';

interface AdminProps {
  setView: (view: string) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  transactions?: any[];
  updateTransactionStatus?: (id: string, status: string) => void;
  formatCurrency?: (a: number) => string;
}

const EMAIL_TEMPLATES = [
  { id: 'welcome', name: 'Welcome Email', subject: 'Welcome to AxiTrades!', body: 'Dear {name},\n\nWelcome to AxiTrades! Your account has been created successfully.\n\nAccount Number: {accountNumber}\n\nYou can now deposit funds and start trading.\n\nBest regards,\nAxiTrades Team' },
  { id: 'deposit_confirmed', name: 'Deposit Confirmed', subject: 'Deposit Confirmed - {amount}', body: 'Dear {name},\n\nYour deposit of {amount} has been confirmed and credited to your account.\n\nReference: {reference}\n\nYou can now start trading.\n\nBest regards,\nAxiTrades Team' },
  { id: 'withdrawal_processed', name: 'Withdrawal Processed', subject: 'Withdrawal Processed - {amount}', body: 'Dear {name},\n\nYour withdrawal of {amount} has been processed.\n\nReference: {reference}\n\nFunds will arrive within 1-3 business days.\n\nBest regards,\nAxiTrades Team' },
  { id: 'kyc_approved', name: 'KYC Approved', subject: 'KYC Verification Approved', body: 'Dear {name},\n\nYour KYC verification has been approved. You now have full access to all trading features.\n\nBest regards,\nAxiTrades Team' },
  { id: 'kyc_rejected', name: 'KYC Rejected', subject: 'KYC Verification Update', body: 'Dear {name},\n\nYour KYC verification was not approved. Reason: {reason}\n\nPlease resubmit your documents.\n\nBest regards,\nAxiTrades Team' },
  { id: 'password_reset', name: 'Password Reset', subject: 'Password Reset Request', body: 'Dear {name},\n\nYou requested a password reset. Click the link below to reset your password:\n\n{resetLink}\n\nIf you did not request this, please ignore this email.\n\nBest regards,\nAxiTrades Team' },
  { id: 'trade_alert', name: 'Trade Alert', subject: 'Trade Alert - {symbol}', body: 'Dear {name},\n\nYour trade alert for {symbol} has been triggered.\n\nCurrent Price: {price}\n\nBest regards,\nAxiTrades Team' },
  { id: 'maintenance', name: 'Maintenance Notice', subject: 'Scheduled Maintenance', body: 'Dear {name},\n\nWe will be performing scheduled maintenance on {date} from {startTime} to {endTime}.\n\nDuring this time, trading may be temporarily unavailable.\n\nBest regards,\nAxiTrades Team' },
];

export default function AdminDashboardView({ setView, showToast, transactions = [], updateTransactionStatus, formatCurrency }: AdminProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'transactions' | 'emails'>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [emailTemplate, setEmailTemplate] = useState(EMAIL_TEMPLATES[0]);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailSubject, setEmailSubject] = useState(EMAIL_TEMPLATES[0].subject);
  const [emailBody, setEmailBody] = useState(EMAIL_TEMPLATES[0].body);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailLog, setEmailLog] = useState<any[]>([]);

  const fmt = formatCurrency || ((a: number) => `$${a.toLocaleString()}`);

  // Real client records from the admin API — never seeded or mocked.
  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const fetchUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await fetch('/api/users', { headers: await adminAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.error || 'Unable to load users');
      const list = (Array.isArray(data.users) ? data.users : []).map((u: any) => {
        const kycRaw = String(u.kycStatus || u.kyc || '').toUpperCase();
        const kyc = kycRaw.includes('APPROV') || kycRaw.includes('VERIF') ? 'Verified'
          : kycRaw.includes('REJECT') ? 'Rejected'
          : kycRaw.includes('PEND') || kycRaw.includes('REVIEW') ? 'Pending' : 'Not Started';
        const statusRaw = String(u.status || 'active').toLowerCase();
        const status = statusRaw.includes('suspend') || statusRaw.includes('block') ? 'Suspended' : 'Active';
        const email = String(u.email || '');
        return {
          id: String(u.id || email),
          name: String(u.name || u.displayName || email.split('@')[0] || 'Client'),
          email,
          account: String(u.account || (String(u.id || '').replace(/\D/g, '').slice(-7) || '—')),
          kyc,
          balance: Number(u.balance) || 0,
          status,
        };
      });
      setUsers(list);
    } catch (err: any) {
      showToast(err?.message || 'Unable to load users.', 'error');
    } finally {
      setUsersLoading(false);
    }
  };
  useEffect(() => { void fetchUsers(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const handleSendEmail = async () => {
    if (!emailRecipient.trim()) { showToast('Please enter a recipient email', 'error'); return; }
    setSendingEmail(true);
    try {
      /*
       * Use the admin branded-email endpoint rather than the transactional
       * /api/email/send. That endpoint takes the message itself, renders it in
       * the Axi template, and writes axi_admin_email_log + an audit entry — so
       * there is a record of what was sent to whom and by which admin.
       */
      const res = await fetch('/api/admin/send-email', {
        method: 'POST',
        credentials: 'include',
        headers: await adminAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          email: emailRecipient,
          subject: emailSubject,
          title: emailSubject,
          message: emailBody,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to send');
      const log = { id: data.id || Date.now().toString(), to: emailRecipient, subject: emailSubject, template: emailTemplate.name, sentAt: new Date().toISOString(), status: 'Sent' };
      setEmailLog(prev => [log, ...prev]);
      showToast(`Email sent to ${emailRecipient}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to send email', 'error');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleTemplateChange = (template: any) => {
    setEmailTemplate(template);
    setEmailSubject(template.subject);
    setEmailBody(template.body);
  };

  const filteredUsers = users.filter(u => u.name.toLowerCase().includes(searchQuery.toLowerCase()) || u.email.toLowerCase().includes(searchQuery.toLowerCase()) || u.account.includes(searchQuery));

  const tabs = [
    { key: 'overview' as const, label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'users' as const, label: 'Users', icon: <Users className="w-4 h-4" /> },
    { key: 'transactions' as const, label: 'Transactions', icon: <DollarSign className="w-4 h-4" /> },
    { key: 'emails' as const, label: 'Email Center', icon: <Mail className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-slate-900 text-white py-4 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#E3000F] flex items-center justify-center">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-black uppercase tracking-tight">Admin Control Panel</h1>
              <p className="text-xs text-slate-400 font-medium">AxiTrades Management Console</p>
            </div>
          </div>
          <button onClick={() => setView('home')} className="text-xs font-bold text-slate-400 hover:text-white transition-colors">Exit Admin</button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex gap-1 mb-6 bg-white rounded-xl border border-slate-200 p-1 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab.key ? 'bg-[#E3000F] text-white shadow-md' : 'text-slate-600 hover:bg-slate-100'}`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <AdminFundingQueue showToast={showToast} />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Users', value: users.length, icon: <Users className="w-5 h-5" />, color: 'bg-blue-100 text-blue-600' },
                    { label: 'Active Users', value: users.filter(u => u.status === 'Active').length, icon: <Activity className="w-5 h-5" />, color: 'bg-emerald-100 text-emerald-600' },
                    { label: 'Pending KYC', value: users.filter(u => u.kyc === 'Pending').length, icon: <Clock className="w-5 h-5" />, color: 'bg-amber-100 text-amber-600' },
                    { label: 'Total Balance', value: fmt(users.reduce((s, u) => s + u.balance, 0)), icon: <DollarSign className="w-5 h-5" />, color: 'bg-purple-100 text-purple-600' },
                  ].map(stat => (
                    <div key={stat.label} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">{stat.label}</p>
                          <p className="text-2xl font-black text-slate-900 mt-1">{stat.value}</p>
                        </div>
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.color}`}>{stat.icon}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight mb-4">Recent Users</h3>
                    <div className="space-y-3">
                      {!usersLoading && users.length === 0 && (
                        <p className="text-xs text-slate-400 py-4 text-center">No client accounts exist yet.</p>
                      )}
                      {usersLoading && (
                        <p className="text-xs text-slate-400 py-4 text-center">Loading real client records…</p>
                      )}
                      {users.slice(0, 4).map(u => (
                        <div key={u.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-[#E3000F]/10 flex items-center justify-center text-[#E3000F] font-bold text-xs">{u.name.charAt(0)}</div>
                            <div>
                              <p className="text-sm font-bold text-slate-900">{u.name}</p>
                              <p className="text-xs text-slate-500">{u.email}</p>
                            </div>
                          </div>
                          <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${u.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : u.status === 'Suspended' ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600'}`}>{u.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                    <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight mb-4">Quick Actions</h3>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { label: 'Send Email', icon: <Mail className="w-4 h-4" />, tab: 'emails' },
                        { label: 'Manage Users', icon: <Users className="w-4 h-4" />, tab: 'users' },
                        { label: 'Review Transactions', icon: <DollarSign className="w-4 h-4" />, tab: 'transactions' },
                        { label: 'Reload Users', icon: <RefreshCw className="w-4 h-4" />, tab: 'users' },
                      ].map(action => (
                        <button key={action.label} onClick={() => { setActiveTab(action.tab as any); if (action.label === 'Reload Users') void fetchUsers(); }} className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors text-sm font-bold text-slate-700">
                          {action.icon} {action.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'users' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search users..." className="w-full pl-10 pr-4 py-2.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl focus:border-[#E3000F] outline-none transition-all" />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">User</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Account</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">KYC</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Balance</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usersLoading && (
                        <tr><td colSpan={6} className="text-center py-10 text-slate-400 font-medium">Loading real client records…</td></tr>
                      )}
                      {!usersLoading && users.length === 0 && (
                        <tr><td colSpan={6} className="text-center py-10 text-slate-400 font-medium">No client accounts exist yet.</td></tr>
                      )}
                      {!usersLoading && filteredUsers.map(u => (
                        <tr key={u.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                          <td className="px-4 py-3">
                            <div>
                              <p className="text-sm font-bold text-slate-900">{u.name}</p>
                              <p className="text-xs text-slate-500">{u.email}</p>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm font-mono text-slate-600">#{u.account}</td>
                          <td className="px-4 py-3">
                            <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${u.kyc === 'Verified' ? 'bg-emerald-100 text-emerald-700' : u.kyc === 'Pending' ? 'bg-amber-100 text-amber-700' : u.kyc === 'Rejected' ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600'}`}>{u.kyc}</span>
                          </td>
                          <td className="px-4 py-3 text-sm font-mono font-bold text-slate-900">{fmt(u.balance)}</td>
                          <td className="px-4 py-3">
                            <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${u.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : u.status === 'Suspended' ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600'}`}>{u.status}</span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              <button onClick={() => setSelectedUser(u)} className="p-1.5 rounded-lg hover:bg-slate-200 transition-colors text-slate-500"><Eye className="w-4 h-4" /></button>
                              <button onClick={() => { setEmailRecipient(u.email); setActiveTab('emails'); }} className="p-1.5 rounded-lg hover:bg-slate-200 transition-colors text-slate-500"><Mail className="w-4 h-4" /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'transactions' && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-200">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Transaction Management</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Type</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Amount</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Method</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Status</th>
                        <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.length === 0 ? (
                        <tr><td colSpan={5} className="text-center py-12 text-slate-400 font-medium">No transactions to review.</td></tr>
                      ) : (
                        transactions.map((tx: any) => (
                          <tr key={tx.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                            <td className="px-4 py-3 text-sm font-bold text-slate-900">{tx.type}</td>
                            <td className="px-4 py-3 text-sm font-mono font-bold text-slate-900">{fmt(tx.amount)}</td>
                            <td className="px-4 py-3 text-sm text-slate-600">{tx.method}</td>
                            <td className="px-4 py-3">
                              <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${tx.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : tx.status === 'Pending' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>{tx.status}</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1">
                                <button onClick={() => updateTransactionStatus?.(tx.id, 'Completed')} className="p-1.5 rounded-lg hover:bg-emerald-100 transition-colors text-emerald-600"><Check className="w-4 h-4" /></button>
                                <button onClick={() => updateTransactionStatus?.(tx.id, 'Rejected')} className="p-1.5 rounded-lg hover:bg-red-100 transition-colors text-red-600"><X className="w-4 h-4" /></button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'emails' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight mb-3">Email Templates</h3>
                  <div className="space-y-1">
                    {EMAIL_TEMPLATES.map(t => (
                      <button
                        key={t.id}
                        onClick={() => handleTemplateChange(t)}
                        className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold transition-colors ${emailTemplate.id === t.id ? 'bg-[#E3000F] text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">Compose Email</h3>

                  <div className="bg-gradient-to-r from-[#E3000F] to-red-700 rounded-xl p-4 text-white">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                        <span className="text-white font-black text-lg">AX</span>
                      </div>
                      <div>
                        <p className="font-black text-lg">AxiTrades</p>
                        <p className="text-xs text-red-100">Trade with confidence</p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Recipient Email</label>
                    <input type="email" value={emailRecipient} onChange={e => setEmailRecipient(e.target.value)} placeholder="recipient@example.com" className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Subject</label>
                    <input type="text" value={emailSubject} onChange={e => setEmailSubject(e.target.value)} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Body</label>
                    <textarea value={emailBody} onChange={e => setEmailBody(e.target.value)} rows={10} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all resize-none font-mono" />
                    <p className="text-[10px] text-slate-400 mt-1">Use placeholders: {'{name}'}, {'{amount}'}, {'{reference}'}, {'{accountNumber}'}, {'{reason}'}, {'{resetLink}'}, {'{symbol}'}, {'{price}'}, {'{date}'}, {'{startTime}'}, {'{endTime}'}</p>
                  </div>
                  <button
                    onClick={handleSendEmail}
                    disabled={sendingEmail || !emailRecipient.trim()}
                    className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E3000F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 disabled:opacity-50"
                  >
                    {sendingEmail ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    {sendingEmail ? 'Sending...' : 'Send Email'}
                  </button>

                  {emailLog.length > 0 && (
                    <div className="mt-4 border-t border-slate-200 pt-4">
                      <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Sent Emails</h4>
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {emailLog.map(log => (
                          <div key={log.id} className="flex items-center justify-between p-2 bg-slate-50 rounded-lg text-xs">
                            <div>
                              <p className="font-bold text-slate-700">{log.subject}</p>
                              <p className="text-slate-500">To: {log.to} • {new Date(log.sentAt).toLocaleString()}</p>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">{log.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}


          </motion.div>
        </AnimatePresence>
      </div>

      {selectedUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-slate-900">User Details</h3>
              <button onClick={() => setSelectedUser(null)} className="p-1 rounded-lg hover:bg-slate-100"><X className="w-5 h-5 text-slate-500" /></button>
            </div>
            <div className="space-y-3">
              {[
                { label: 'Name', value: selectedUser.name },
                { label: 'Email', value: selectedUser.email },
                { label: 'Account', value: `#${selectedUser.account}` },
                { label: 'KYC Status', value: selectedUser.kyc },
                { label: 'Balance', value: fmt(selectedUser.balance) },
                { label: 'Joined', value: selectedUser.joined },
                { label: 'Status', value: selectedUser.status },
              ].map(item => (
                <div key={item.label} className="flex justify-between text-sm">
                  <span className="text-slate-500 font-medium">{item.label}</span>
                  <span className="font-bold text-slate-900">{item.value}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-4 border-t border-slate-200">
              <button onClick={() => { setEmailRecipient(selectedUser.email); setActiveTab('emails'); setSelectedUser(null); }} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white bg-[#E3000F] hover:bg-red-700 transition-colors">Send Email</button>
              <button onClick={() => setSelectedUser(null)} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}