import { Lock, ArrowRight } from 'lucide-react';

const AREA_LABELS: Record<string, string> = {
  dashboard: 'trading dashboard',
  deposit: 'deposit',
  funds: 'funds area',
  settings: 'account settings',
  profile: 'profile',
  funding_history: 'funding history',
  quick_deposit: 'quick deposit',
};

interface LoginGateProps {
  view: string;
  setView: (view: string) => void;
  openSignUp: () => void;
}

/**
 * Rendered in place of protected views when there is no authenticated session.
 * Money and account surfaces are never shown to logged-out visitors.
 */
export default function LoginGate({ view, setView, openSignUp }: LoginGateProps) {
  const area = AREA_LABELS[view] ?? 'this area';
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16 bg-slate-50">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E3000F]/10 flex items-center justify-center mb-5">
          <Lock className="w-6 h-6 text-[#E3000F]" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-medium text-[#16161A] tracking-tight">Log in to continue</h1>
        <p className="text-sm text-slate-500 leading-relaxed mt-3">
          The {area} is available to registered Axi clients. Balances, deposits and trading
          actions require an authenticated account — nothing here is shown to logged-out visitors.
        </p>
        <div className="mt-7 space-y-3">
          <button
            onClick={() => setView('login')}
            className="w-full h-[3.25rem] rounded-lg text-[1.05rem] font-semibold text-white bg-[#E3000F] hover:bg-[#B5000B] transition-colors flex items-center justify-center gap-2"
          >
            Log in <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            onClick={openSignUp}
            className="w-full h-[3.25rem] rounded-lg text-[1.05rem] font-semibold text-[#16161A] bg-white border border-[#E2E2E2] hover:bg-[#FAFAFA] transition-colors"
          >
            Open an account
          </button>
        </div>
        <button
          onClick={() => setView('home')}
          className="mt-5 text-sm text-slate-500 hover:text-slate-700 underline underline-offset-4"
        >
          Back to home
        </button>
      </div>
    </div>
  );
}
