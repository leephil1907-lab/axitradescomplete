import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, ShieldCheck, ArrowRight, CheckCircle2, AlertTriangle, RefreshCw, KeyRound } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onSuccessLogin?: () => void;
}

export default function ForgotPasswordModal({ isOpen, onClose, showToast }: Props) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const requestCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/password-reset/request', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value }),
      });
      if (!response.ok) throw new Error('Password recovery is temporarily unavailable.');
      setSent(true);
      showToast('If the account exists, a six-digit reset code has been sent.', 'success');
    } catch (err: any) {
      setError(err?.message || 'Password recovery is temporarily unavailable.');
    } finally { setBusy(false); }
  };

  const completeReset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) { setError('Enter the six-digit code from your email.'); return; }
    if (newPassword.length < 8 || newPassword.length > 128) { setError('Your new password must contain 8 to 128 characters.'); return; }
    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/password-reset/complete', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code, newPassword }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'The reset code is invalid or expired.');
      setCompleted(true);
      showToast('Password updated. Sign in using your new password.', 'success');
    } catch (err: any) {
      setError(err?.message || 'Unable to reset the password.');
    } finally { setBusy(false); }
  };

  const resetModal = () => {
    setEmail(''); setCode(''); setNewPassword(''); setSent(false); setCompleted(false); setError('');
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
        <motion.div initial={{ opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .96 }}
          className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
          <div className="bg-slate-950 text-white p-5 flex items-center justify-between">
            <div className="flex items-center gap-3"><span className="text-2xl font-black text-[#E3000F]">axi</span><span className="text-xs font-bold uppercase tracking-wider text-slate-300 border-l border-slate-700 pl-3">Password Recovery</span></div>
            <button onClick={resetModal} aria-label="Close password recovery"><X className="w-5 h-5" /></button>
          </div>
          <div className="p-6">
            {completed ? (
              <div className="text-center py-5">
                <CheckCircle2 className="mx-auto w-14 h-14 text-emerald-500" />
                <h3 className="mt-4 text-lg font-bold">Password updated</h3>
                <p className="mt-2 text-sm text-slate-500">Your password has been changed. All previous customer sessions have been revoked.</p>
                <button onClick={resetModal} className="mt-5 w-full rounded-xl bg-[#E3000F] text-white py-3 font-bold">Return to sign in</button>
              </div>
            ) : !sent ? (
              <form onSubmit={requestCode} className="space-y-5">
                <div><h3 id="forgot-password-title" className="text-lg font-bold">Forgot your password?</h3><p className="mt-1 text-sm text-slate-500">Enter your registered email. If an account exists, a one-time six-digit code will be sent to it.</p></div>
                {error && <div className="bg-red-50 text-red-700 p-3 rounded-xl text-xs flex gap-2"><AlertTriangle className="w-4 h-4" />{error}</div>}
                <div className="relative"><Mail className="absolute left-3 top-3 w-4 h-4 text-slate-400" /><input value={email} onChange={event => setEmail(event.target.value)} type="email" autoComplete="email" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 p-3" placeholder="you@example.com" required /></div>
                <button disabled={busy} className="w-full rounded-xl bg-[#E3000F] text-white py-3 font-bold flex items-center justify-center gap-2 disabled:opacity-60">{busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <><ShieldCheck className="w-4 h-4" />Send reset code<ArrowRight className="w-4 h-4" /></>}</button>
              </form>
            ) : (
              <form onSubmit={completeReset} className="space-y-5">
                <div><h3 className="text-lg font-bold">Set a new password</h3><p className="mt-1 text-sm text-slate-500">Enter the six-digit code sent to <strong>{email}</strong>, then choose a new password.</p></div>
                {error && <div className="bg-red-50 text-red-700 p-3 rounded-xl text-xs flex gap-2"><AlertTriangle className="w-4 h-4" />{error}</div>}
                <div className="relative"><KeyRound className="absolute left-3 top-3 w-4 h-4 text-slate-400" /><input value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-10 p-3 tracking-[.35em]" placeholder="6-digit code" required /></div>
                <input value={newPassword} onChange={event => setNewPassword(event.target.value)} type="password" autoComplete="new-password" minLength={8} maxLength={128} className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3" placeholder="New password (8–128 characters)" required />
                <button disabled={busy} className="w-full rounded-xl bg-[#E3000F] text-white py-3 font-bold flex items-center justify-center gap-2 disabled:opacity-60">{busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <><ShieldCheck className="w-4 h-4" />Update password<ArrowRight className="w-4 h-4" /></>}</button>
                <button type="button" onClick={() => { setSent(false); setCode(''); setNewPassword(''); setError(''); }} className="w-full text-sm font-bold text-[#E3000F]">Request another code</button>
              </form>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
