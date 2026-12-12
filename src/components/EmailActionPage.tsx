import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, RefreshCw } from 'lucide-react';

export default function EmailActionPage() {
  const isVerification = window.location.pathname === '/verify-email';
  const token = new URLSearchParams(window.location.search).get('token') || '';
  const [busy, setBusy] = useState(isVerification && Boolean(token));
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isVerification) return;
    if (!token) { setError('This verification link is missing or invalid.'); setBusy(false); return; }
    let active = true;
    fetch('/api/auth/verification/confirm', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    }).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Email verification could not be completed.');
      if (active) setDone(true);
    }).catch(reason => {
      if (active) setError(reason?.message || 'This verification link is invalid or expired.');
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [isVerification, token]);

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-slate-950 text-white p-7">
          <div className="h-12 w-12 rounded-xl bg-[#E3000F] flex items-center justify-center font-black text-2xl">axi</div>
          <h1 className="mt-5 text-2xl font-bold">{isVerification ? 'Verify your email' : 'Password recovery'}</h1>
          <p className="mt-2 text-sm text-slate-400">Axi account security</p>
        </div>
        <div className="p-7">
          {error && <div className="mb-5 bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl flex gap-2 text-sm"><AlertTriangle className="w-5 h-5 shrink-0" />{error}</div>}
          {done ? <div className="text-center py-4"><CheckCircle2 className="mx-auto w-14 h-14 text-emerald-500" /><h2 className="mt-4 text-xl font-bold">Email verified</h2><p className="mt-2 text-sm text-slate-500">Your email address is confirmed. You can now sign in to your Axi account.</p></div>
            : busy ? <div className="text-center py-5 text-sm text-slate-500"><RefreshCw className="mx-auto w-6 h-6 animate-spin mb-3" />Verifying your email…</div>
            : !error ? <p className="text-sm text-slate-600">For password recovery, use the Forgot Password option on the sign-in page to request a one-time code.</p> : null}
          <a href="/login" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#E3000F] px-5 py-3 text-white font-bold"><Lock className="w-4 h-4" /> Go to sign in</a>
        </div>
      </div>
    </div>
  );
}
