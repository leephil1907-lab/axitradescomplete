import { ArrowUpRight, Monitor, Smartphone, ShieldCheck, Globe, HelpCircle, ExternalLink } from 'lucide-react';

interface MT5SessionProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  setView: (view: string) => void;
}

const DOWNLOADS = [
  { name: 'Android', icon: Smartphone, href: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader5', detail: 'Google Play · MetaQuotes' },
  { name: 'iPhone / iPad', icon: Smartphone, href: 'https://apps.apple.com/app/metatrader-5/id413251709', detail: 'App Store · MetaQuotes' },
  { name: 'Windows / Mac', icon: Monitor, href: 'https://www.metatrader5.com/en/download', detail: 'Official MetaTrader website' },
];

const configuredWebTerminal = (() => {
  const value = import.meta.env.VITE_MT5_WEB_TERMINAL_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
})();

export default function MT5Session({ setView }: MT5SessionProps) {
  return (
    <main className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 px-4 py-16 text-center">
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white/80">
            <Globe className="h-4 w-4" /> MetaTrader 5
          </div>
          <h1 className="mb-4 text-3xl font-black uppercase tracking-tight text-white md:text-5xl">Continue with <span className="text-[#E3000F]">MT5</span></h1>
          <p className="mx-auto max-w-2xl text-base leading-7 text-slate-300 md:text-lg">
            Trade from your browser using your broker's official MT5 WebTerminal, or use the official MetaTrader app.
            Your MT5 password is entered in MetaTrader, not on AxiTrades.
          </p>
        </div>
      </section>

      <section className="px-4 py-12">
        <div className="mx-auto max-w-5xl">
          <div className="mb-7 text-center">
            <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900">Choose how to open MT5</h2>
            <p className="mt-2 text-sm text-slate-600">Browser access requires your broker to provide and enable its official MT5 WebTerminal.</p>
          </div>

          <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2 text-slate-900"><Globe className="h-5 w-5 text-[#E3000F]" /><h3 className="font-black">Open MT5 in your browser</h3></div>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  No download is required. Sign in on the broker-hosted terminal using your existing MT5 account credentials.
                </p>
                {!configuredWebTerminal && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                  Browser terminal setup is pending. AxiTrades will enable this link when the supported broker supplies its official HTTPS WebTerminal address. Do not enter account details into an unverified website.
                </p>}
              </div>
              {configuredWebTerminal ? (
                <a href={configuredWebTerminal} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-5 py-3 text-sm font-bold text-white hover:bg-red-700">
                  Open MT5 WebTerminal <ExternalLink className="h-4 w-4" />
                </a>
              ) : (
                <span className="rounded-lg bg-slate-100 px-5 py-3 text-sm font-bold text-slate-500">Not configured yet</span>
              )}
            </div>
          </div>

          <div className="mb-7 text-center">
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">Or use the MetaTrader app</h2>
            <p className="mt-2 text-sm text-slate-600">Choose your device and use the official MetaQuotes download.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {DOWNLOADS.map(({ name, icon: Icon, href, detail }) => (
              <a key={name} href={href} target="_blank" rel="noopener noreferrer"
                className="group flex min-h-44 flex-col items-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-[#E3000F] hover:shadow-lg">
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#E3000F]"><Icon className="h-6 w-6" /></span>
                <span className="text-lg font-black text-slate-900">{name}</span>
                <span className="mt-1 text-xs text-slate-500">{detail}</span>
                <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-bold text-[#E3000F]">Open MT5 <ArrowUpRight className="h-4 w-4" /></span>
              </a>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-slate-900"><ShieldCheck className="h-5 w-5 text-emerald-600" /><h3 className="font-black">Sign in with your existing broker account</h3></div>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Open the broker's official MT5 WebTerminal or the MetaTrader app.</li>
              <li>Select the exact trading server supplied by your broker.</li>
              <li>Enter your MT5 account number and trading password in the broker terminal or official app.</li>
            </ol>
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              AxiTrades does not receive or store your MetaTrader password. Your broker must support MT5 web trading and provide the correct server details.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3"><HelpCircle className="h-5 w-5 text-slate-500" /><span className="text-sm text-slate-700">Need help finding your broker server?</span></div>
            <button onClick={() => setView('support')} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">Contact support</button>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">AxiTrades Web Trader remains available separately in your dashboard. An MT5 account cannot be used to sign in to MT5.</p>
        </div>
      </section>
    </main>
  );
}
