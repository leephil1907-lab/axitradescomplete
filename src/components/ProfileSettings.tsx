import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, Shield, Bell, Lock, LogOut, ChevronRight, Check, Edit2, Camera, Languages, Clock, CreditCard, Wallet, Settings, HelpCircle, Save, X } from 'lucide-react';

export default function ProfileSettings({ showToast, setView, user, isDarkMode, toggleDarkMode, logout, displayCurrency = 'USD', setDisplayCurrency }: { showToast: any; setView: any; user?: any; isDarkMode?: boolean; toggleDarkMode?: () => void; logout?: () => Promise<void>; displayCurrency?: string; setDisplayCurrency?: (c: 'USD' | 'EUR' | 'GBP') => void }) {
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'notifications' | 'preferences'>('profile');
  const [isEditing, setIsEditing] = useState(false);
  // Real identity from the authenticated session — no placeholder personas.
  const displayName = String(user?.displayName || user?.name || '').trim();
  const [firstName, setFirstName] = useState(displayName.split(' ')[0] || '');
  const [lastName, setLastName] = useState(displayName.split(' ').slice(1).join(' ') || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [country, setCountry] = useState(user?.country || '');
  const [language, setLanguage] = useState('en');
  const [timezone, setTimezone] = useState('UTC+0 (GMT)');

  /*
   * Read from the server rather than assuming: this panel previously showed a
   * hard-coded "Not enabled" even for an account with two-factor switched on.
   */
  const [twoFactor, setTwoFactor] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/mfa/status', { credentials: 'include', cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (!cancelled && res.ok && data.success) setTwoFactor(Boolean(data.enabled));
      } catch { /* leave as-is */ }
    })();
    return () => { cancelled = true; };
  }, []);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [smsNotifications, setSmsNotifications] = useState(false);
  const [tradeAlerts, setTradeAlerts] = useState(true);
  const [marketingEmails, setMarketingEmails] = useState(false);

  // Preferences persist on this device — they are real client-side settings.
  useEffect(() => {
    try {
      const raw = localStorage.getItem('axi_profile_prefs');
      if (raw) {
        const p = JSON.parse(raw);
        if (typeof p.language === 'string') setLanguage(p.language);
        if (typeof p.timezone === 'string') setTimezone(p.timezone);
        if (typeof p.country === 'string') setCountry(p.country);
        if (typeof p.phone === 'string') setPhone(p.phone);
      }
      const notif = localStorage.getItem('axi_profile_notifications');
      if (notif) {
        const n = JSON.parse(notif);
        if (typeof n.emailNotifications === 'boolean') setEmailNotifications(n.emailNotifications);
        if (typeof n.smsNotifications === 'boolean') setSmsNotifications(n.smsNotifications);
        if (typeof n.tradeAlerts === 'boolean') setTradeAlerts(n.tradeAlerts);
        if (typeof n.marketingEmails === 'boolean') setMarketingEmails(n.marketingEmails);
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try { localStorage.setItem('axi_profile_prefs', JSON.stringify({ language, timezone, country, phone })); } catch { /* ignore */ }
  }, [language, timezone, country, phone]);
  useEffect(() => {
    try { localStorage.setItem('axi_profile_notifications', JSON.stringify({ emailNotifications, smsNotifications, tradeAlerts, marketingEmails })); } catch { /* ignore */ }
  }, [emailNotifications, smsNotifications, tradeAlerts, marketingEmails]);

  const handleSave = async () => {
    const nextName = `${firstName} ${lastName}`.trim();
    if (!nextName) {
      showToast('Enter your first and last name.', 'error');
      return;
    }
    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, phone, country, language, timezone }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Profile could not be saved.');
      setIsEditing(false);
      window.dispatchEvent(new Event('axi_session_changed'));
      showToast('Profile changes saved to your Axi account.', 'success');
    } catch (error: any) {
      showToast(`Could not update profile: ${error?.message || 'please try again.'}`, 'error');
    }
  };
  const handleLogout = async () => {
    try {
      await logout?.();
      showToast('Logged out successfully.', 'info');
      setView('home');
    } catch {
      showToast('Log out failed — please try again.', 'error');
    }
  };

  const tabs = [
    { key: 'profile' as const, label: 'Profile', icon: <User className="w-4 h-4" /> },
    { key: 'security' as const, label: 'Security', icon: <Shield className="w-4 h-4" /> },
    { key: 'notifications' as const, label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { key: 'preferences' as const, label: 'Preferences', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8"><div className="max-w-4xl mx-auto"><div className="mb-6"><div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2"><User className="w-4 h-4" /><span>Account</span><ChevronRight className="w-3 h-3" /><span className="text-[#E3000F]">Profile & Settings</span></div><h1 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight">Profile & Settings</h1><p className="text-sm text-slate-500 font-medium mt-1">Manage your personal information, security, and preferences.</p></div><div className="grid grid-cols-1 lg:grid-cols-4 gap-6"><div className="lg:col-span-1"><div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-2 space-y-1">{tabs.map(tab => (<button key={tab.key} onClick={() => setActiveTab(tab.key)} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${activeTab === tab.key ? 'bg-[#E3000F] text-white shadow-md shadow-red-500/20' : 'text-slate-600 hover:bg-slate-100'}`}>{tab.icon}{tab.label}</button>))}<div className="border-t border-slate-200 mt-2 pt-2"><button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold text-red-600 hover:bg-red-50 transition-all"><LogOut className="w-4 h-4" />Log Out</button></div></div></div><div className="lg:col-span-3"><AnimatePresence mode="wait"><motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
      {activeTab === 'profile' && (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"><div className="flex items-center gap-5"><div className="w-20 h-20 rounded-2xl bg-slate-100 flex items-center justify-center overflow-hidden"><User className="w-8 h-8 text-slate-400" /></div><div><h2 className="text-xl font-black text-slate-900">{firstName} {lastName}</h2><p className="text-sm text-slate-500 font-medium">{email}</p>{(function () { const k = String(user?.kycStatus || '').toUpperCase(); const verified = k.includes('APPROV') || k.includes('VERIF'); const pending = k.includes('PEND') || k.includes('REVIEW'); return (
                      <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full mt-1 ${verified ? 'bg-emerald-100 text-emerald-700' : pending ? 'bg-amber-100 text-amber-700' : 'bg-slate-200 text-slate-600'}`}><Check className="w-3 h-3" /> {verified ? 'Verified' : pending ? 'Verification pending' : 'Not verified'}</span>
                    ); })()}</div><button onClick={() => setIsEditing(!isEditing)} className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">{isEditing ? <X className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}{isEditing ? 'Cancel' : 'Edit'}</button></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">First Name</label><input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} disabled={!isEditing} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-500" /></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Last Name</label><input type="text" value={lastName} onChange={e => setLastName(e.target.value)} disabled={!isEditing} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-500" /></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Email Address</label><input type="email" value={email} disabled title="Email changes require a separate verification process." className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-500" /></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Phone Number</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} disabled={!isEditing} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-500" /></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Country</label><select value={country} onChange={e => setCountry(e.target.value)} disabled={!isEditing} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-500"><option>United States</option><option>United Kingdom</option><option>Australia</option><option>Germany</option><option>France</option><option>Japan</option><option>Singapore</option></select></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Timezone</label><select value={timezone} onChange={e => setTimezone(e.target.value)} disabled={!isEditing} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-500"><option>UTC-5 (EST)</option><option>UTC-8 (PST)</option><option>UTC+0 (GMT)</option><option>UTC+1 (CET)</option><option>UTC+8 (SGT)</option><option>UTC+9 (JST)</option></select></div></div>{isEditing && (<div className="flex justify-end gap-3 pt-4 border-t border-slate-200"><button onClick={() => setIsEditing(false)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">Cancel</button><button onClick={handleSave} className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#E3000F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"><Save className="w-4 h-4" /> Save Changes</button></div>)}</div>)}
      {activeTab === 'security' && (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"><h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Security Settings</h2><div className="space-y-4"><div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center"><Lock className="w-5 h-5 text-blue-600" /></div><div><p className="font-bold text-slate-900 text-sm">Password</p><p className="text-xs text-slate-500">A one-time reset code is sent to your registered email</p></div></div><button type="button" onClick={async () => { if (!user?.email) { showToast('No registered email is available for this account.', 'error'); return; } try { const response = await fetch('/api/auth/password-reset/request', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email }) }); if (!response.ok) throw new Error('Password recovery is temporarily unavailable.'); showToast('If the account exists, a reset code has been sent to your email.', 'success'); } catch (e: any) { showToast(`Could not request password reset: ${e?.message || 'please try again.'}`, 'error'); } }} className="px-4 py-2 rounded-xl text-sm font-bold text-[#E3000F] hover:bg-red-50 transition-colors">Change</button></div><div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center"><Shield className="w-5 h-5 text-emerald-600" /></div><div><p className="font-bold text-slate-900 text-sm">Two-Factor Authentication</p><p className="text-xs text-slate-500">{twoFactor ? 'Enabled' : 'Not enabled'}</p></div></div><button onClick={() => setView('settings')} className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${twoFactor ? 'text-red-600 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}`}>{twoFactor ? 'Manage' : 'Enable'}</button></div><div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200"><div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center"><Clock className="w-5 h-5 text-amber-600" /></div><div><p className="font-bold text-slate-900 text-sm">Active Sessions</p><p className="text-xs text-slate-500">Signed in on this device</p></div></div><button type="button" onClick={() => showToast('Session management is handled by the authentication service — only this device is signed in.', 'info')} className="px-4 py-2 rounded-xl text-sm font-bold text-[#E3000F] hover:bg-red-50 transition-colors">Manage</button></div></div></div>)}
      {activeTab === 'notifications' && (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"><h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Notification Preferences</h2><div className="space-y-3">{[{ label: 'Email Notifications', desc: 'Receive important account updates via email', value: emailNotifications, setter: setEmailNotifications }, { label: 'SMS Notifications', desc: 'Receive alerts via text message', value: smsNotifications, setter: setSmsNotifications }, { label: 'Trade Alerts', desc: 'Get notified about price movements and order fills', value: tradeAlerts, setter: setTradeAlerts }, { label: 'Marketing Emails', desc: 'Receive promotional offers and news', value: marketingEmails, setter: setMarketingEmails }].map(item => (<div key={item.label} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200"><div><p className="font-bold text-slate-900 text-sm">{item.label}</p><p className="text-xs text-slate-500">{item.desc}</p></div><button onClick={() => item.setter(!item.value)} className={`relative w-11 h-6 rounded-full transition-colors ${item.value ? 'bg-[#E3000F]' : 'bg-slate-300'}`}><span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${item.value ? 'translate-x-5' : 'translate-x-0'}`} /></button></div>))}</div></div>)}
      {activeTab === 'preferences' && (<div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6"><h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Preferences</h2><div className="space-y-4"><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5"><Languages className="w-3.5 h-3.5 inline mr-1" /> Language</label><select value={language} onChange={e => setLanguage(e.target.value)} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"><option value="en">🇬🇧 English (Global)</option><option value="es">🇪🇸 Español</option><option value="fr">🇫🇷 Français</option><option value="de">🇩🇪 Deutsch</option><option value="pt">🇵🇹 Português</option><option value="ar">🇸🇦 العربية</option><option value="zh">🇨🇳 中文</option><option value="ja">🇯🇵 日本語</option></select></div><div className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-200"><div><p className="font-bold text-slate-900 text-sm">Dark Mode</p><p className="text-xs text-slate-500">Switch between light and dark theme</p></div><button onClick={toggleDarkMode} className={`relative w-11 h-6 rounded-full transition-colors ${isDarkMode ? 'bg-[#E3000F]' : 'bg-slate-300'}`}><span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${isDarkMode ? 'translate-x-5' : 'translate-x-0'}`} /></button></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5"><CreditCard className="w-3.5 h-3.5 inline mr-1" /> Display Currency</label><select value={displayCurrency} onChange={e => { const v = e.target.value as 'USD' | 'EUR' | 'GBP'; setDisplayCurrency?.(v); showToast(`Display currency set to ${v}.`, 'success'); }} className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"><option value="USD">USD ($)</option><option value="EUR">EUR (€)</option><option value="GBP">GBP (£)</option></select></div></div><div className="pt-4 border-t border-slate-200"><h3 className="text-sm font-black text-slate-900 uppercase tracking-tight mb-3">Quick Links</h3><div className="grid grid-cols-2 gap-2">{[{ label: 'Funding', icon: <Wallet className="w-4 h-4" />, view: 'funds' }, { label: 'Trading Accounts', icon: <CreditCard className="w-4 h-4" />, view: 'accounts' }, { label: 'Help Centre', icon: <HelpCircle className="w-4 h-4" />, view: 'support' }, { label: 'Legal Documents', icon: <Shield className="w-4 h-4" />, view: 'legal' }].map(link => (<button key={link.label} onClick={() => setView(link.view)} className="flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors border border-slate-200">{link.icon}{link.label}<ChevronRight className="w-3 h-3 ml-auto text-slate-400" /></button>))}</div></div></div>)}
      </motion.div></AnimatePresence></div></div></div></div>
  );
}