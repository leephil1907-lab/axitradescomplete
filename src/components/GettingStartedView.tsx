import PageHero from './axi/PageHero';
import { UserPlus, ShieldCheck, Wallet, ArrowRight, Mail, IdCard, FileText } from 'lucide-react';

/**
 * Getting Started — the sheet's "3 Simple Steps" pattern with links that
 * actually go somewhere: signup wizard → verification (profile, auth-gated) →
 * deposit (auth-gated). Every step is honest about what is required.
 */
export default function GettingStartedView({
  setView,
  openSignUp,
  signedIn = false,
}: {
  setView?: (view: string) => void;
  openSignUp?: () => void;
  signedIn?: boolean;
}) {
  const steps = [
    {
      n: '01',
      icon: UserPlus,
      title: 'Open your account',
      body: 'Choose your country, set a password and complete the short registration wizard. It takes a few minutes and you can start on a demo balance immediately.',
      cta: 'Open an account',
      action: () => (openSignUp ? openSignUp() : setView?.('login')),
    },
    {
      n: '02',
      icon: ShieldCheck,
      title: 'Verify your identity',
      body: 'Upload a government ID and a proof of address. Reviews are handled by the compliance team, typically within 1 to 12 hours, before live trading unlocks.',
      cta: 'Go to verification',
      action: () => setView?.('profile'),
    },
    {
      n: '03',
      icon: Wallet,
      title: 'Fund & trade',
      body: 'Deposit with a card, bank wire, e-wallet or crypto at 0% broker fee, then place your first order from the markets terminal.',
      cta: 'Deposit funds',
      action: () => setView?.('deposit'),
    },
  ];

  const requirements = [
    { icon: Mail, label: 'Email address', note: 'For account credentials and confirmations' },
    { icon: IdCard, label: 'Government ID', note: 'Passport, driving licence or national ID' },
    { icon: FileText, label: 'Proof of address', note: 'Utility bill or bank statement under 90 days' },
  ];

  return (
    <div className="site-editorial-page">
      <PageHero
        label="Getting started"
        title="Three steps to your first trade"
        description="Open an account, verify your identity and fund it — then trade forex, indices, commodities, shares and crypto from one login."
      />

      <div className="home-shell py-12 md:py-16">
        {/* 1-2-3 step strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {steps.map(step => {
            const StepIcon = step.icon;
            return (
              <div key={step.n} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col relative">
                <div className="flex items-center justify-between">
                  <span className="inline-grid h-11 w-11 place-items-center rounded-xl bg-[#E3000F]/10 text-[#E3000F]">
                    <StepIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-3xl font-black text-slate-100 select-none">{step.n}</span>
                </div>
                <h2 className="mt-4 text-base font-black uppercase tracking-wide text-slate-950">{step.title}</h2>
                <p className="mt-2 text-xs leading-5 text-slate-500 flex-1">{step.body}</p>
                <button
                  type="button"
                  onClick={step.action}
                  className="mt-5 w-full py-3 rounded-xl text-[11px] font-black uppercase tracking-wider bg-[#E3000F] hover:bg-red-700 text-white transition cursor-pointer flex items-center justify-center gap-2"
                >
                  {step.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        {/* What you need */}
        <div className="mt-10 rounded-2xl bg-[#0B0D14] text-white p-6 md:p-8">
          <h2 className="text-lg font-black uppercase tracking-wide">What you need ready</h2>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            {requirements.map(req => {
              const ReqIcon = req.icon;
              return (
                <div key={req.label} className="rounded-xl bg-white/5 border border-white/10 p-4 flex items-start gap-3">
                  <ReqIcon className="h-5 w-5 text-[#E3000F] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-black">{req.label}</p>
                    <p className="mt-1 text-xs text-white/55 leading-5">{req.note}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-5 text-xs text-white/45 leading-6">
            Live trading requires a verified account. A demo practice balance is available straight after sign-up so you can explore the platforms first.
          </p>
        </div>

        {/* Closing CTAs */}
        <div className="mt-10 flex flex-wrap gap-3">
{!signedIn && <button
            type="button"
            onClick={() => (openSignUp ? openSignUp() : setView?.('login'))}
            className="px-6 py-3.5 rounded-xl bg-[#E3000F] hover:bg-red-700 text-white text-xs font-black uppercase tracking-wider transition cursor-pointer"
          >
            Open an account
          </button>}
          {!signedIn && <button
            type="button"
            onClick={() => setView?.('login')}
            className="px-6 py-3.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-black uppercase tracking-wider hover:border-slate-400 transition cursor-pointer"
          >
            Log in instead
          </button>}
          <button
            type="button"
            onClick={() => setView?.('fees')}
            className="px-6 py-3.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-black uppercase tracking-wider hover:border-slate-400 transition cursor-pointer"
          >
            See fees
          </button>
        </div>
      </div>
    </div>
  );
}
