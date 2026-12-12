import React from 'react';
import { AlertTriangle, Lock } from 'lucide-react';

export default function EmailActionPage() {
  const isVerification = window.location.pathname === '/verify-email';
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white rounded-2xl overflow-hidden shadow-2xl">
        <div className="bg-slate-950 text-white p-7">
          <div className="h-12 w-12 rounded-xl bg-[#E3000F] flex items-center justify-center font-black text-2xl">axi</div>
          <h1 className="mt-5 text-2xl font-bold">{isVerification ? 'Email verification' : 'Password recovery'}</h1>
          <p className="mt-2 text-sm text-slate-400">Axi account security</p>
        </div>
        <div className="p-7">
          <div className="mb-5 bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl flex gap-2 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            This legacy Firebase action link is no longer supported. Axi customer authentication now uses the secure account service.
          </div>
          <p className="text-sm text-slate-600">Return to sign in. For password recovery, use the Forgot Password option to request a new one-time code.</p>
          <a href="/login" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#E3000F] px-5 py-3 text-white font-bold"><Lock className="w-4 h-4" /> Go to sign in</a>
        </div>
      </div>
    </div>
  );
}
