import { ArrowRight, BarChart3, Globe, Monitor, ShieldCheck } from 'lucide-react';

interface WebTradeProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  setView: (view: string) => void;
}

export default function WebTrade({ showToast, setView }: WebTradeProps) {
  const openSignIn = () => {
    showToast('Sign in to review your account application and trading access.', 'info');
    setView('login');
  };

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="bg-slate-950 px-4 py-20 text-white">
        <div className="mx-auto max-w-6xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-white/75">
            <Globe className="h-4 w-4" /> Axi WebTrader
          </div>
          <h1 className="max-w-3xl text-4xl font-bold tracking-tight md:text-6xl">Trade from your browser</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300 md:text-lg">
            Browser-based trading access will become available after live broker connectivity
            and account provisioning are completed for your account.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={openSignIn} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#E3000F] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-red-700">
              Sign in to your account <ArrowRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setView('platforms')} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10">
              View trading platforms <Monitor className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-5 px-4 py-12 md:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-6">
          <ShieldCheck className="mb-4 h-6 w-6 text-[#E3000F]" />
          <h2 className="font-bold text-slate-900">Account approval</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Complete identity checks and wait for your account application to be approved.</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-6">
          <BarChart3 className="mb-4 h-6 w-6 text-[#E3000F]" />
          <h2 className="font-bold text-slate-900">Broker connection</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Live prices, positions and order execution require a connected broker account.</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-6">
          <Monitor className="mb-4 h-6 w-6 text-[#E3000F]" />
          <h2 className="font-bold text-slate-900">Platform access</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Platform credentials can be issued only after the broker provisions your trading account.</p>
        </article>
      </section>
    </main>
  );
}
