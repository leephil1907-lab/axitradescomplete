import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronDown, Monitor, Server, Smartphone, ShieldCheck, Globe, HelpCircle } from 'lucide-react';
import MetaTraderTerminalPanel, { resolveServerName, resolveWebTerminalUrl, useMetaTraderServerName, type WebTerminalMode } from './MetaTraderTerminalPanel';

interface MT4SessionProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  setView: (view: string) => void;
}

const DOWNLOADS = [
  { name: 'Android', icon: Smartphone, href: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader4', detail: 'Google Play · MetaQuotes' },
  { name: 'iPhone / iPad', icon: Smartphone, href: 'https://apps.apple.com/app/metatrader-4/id496212596', detail: 'App Store · MetaQuotes' },
  { name: 'Windows / Mac', icon: Monitor, href: 'https://www.metatrader4.com/en/download', detail: 'Official MetaTrader website' },
];

const webTerminalUrl = resolveWebTerminalUrl(import.meta.env.VITE_MT4_WEB_TERMINAL_URL);
const buildTimeServerName = resolveServerName(import.meta.env.VITE_MT4_SERVER_NAME);

export default function MT4Session({ setView }: MT4SessionProps) {
  const serverName = useMetaTraderServerName('MT4', buildTimeServerName);
  const [terminalMode, setTerminalMode] = useState<WebTerminalMode>('demo');
  const [serverNames, setServerNames] = useState<string[]>([]);
  const [selectedServerName, setSelectedServerName] = useState('');
  const [serverListLoading, setServerListLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/metatrader/terminal-config', { credentials: 'include' })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (cancelled) return;
        const names = Array.isArray(data?.mt4?.serverNames) ? data.mt4.serverNames.filter((name: unknown): name is string => typeof name === 'string' && name.trim().length > 0) : [];
        setServerNames(names);
        const configured = resolveServerName(data?.mt4?.serverName);
        if (configured && names.includes(configured)) setSelectedServerName(configured);
      })
      .catch(() => undefined)
      .finally(() => { if (!cancelled) setServerListLoading(false); });
    return () => { cancelled = true; };
  }, []);
  const isLiveReady = terminalMode === 'partner' || terminalMode === 'custom';
  return (
    <main className="fade-in min-h-screen bg-[#FAF6EE]">
      <section className="relative overflow-hidden border-b border-[#ECE9E1] bg-[#FAF6EE] px-4 py-16 text-center">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#E4002E]/10 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-[#E4002E]/5 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#E4002E]/25 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#B51632] shadow-sm">
            <Globe className="h-4 w-4" /> MetaTrader 4
          </div>
          <h1 className="mb-4 text-3xl font-black uppercase tracking-tight text-[#131316] md:text-5xl">Continue with <span className="text-[#E4002E]">MT4</span></h1>
          <p className="mx-auto max-w-2xl text-base leading-7 text-slate-600 md:text-lg">
            Trade from your browser using your broker's official MT4 WebTerminal, or use the official MetaTrader app.
            Your MT4 password is entered in MetaTrader, not on AxiTrades.
          </p>
          <a href="#mt4-terminal-session" onClick={() => window.dispatchEvent(new CustomEvent('axi:open-mt-session', { detail: 'MT4' }))} className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#E4002E] px-6 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition hover:bg-[#B51632]">
            <Globe className="h-4 w-4" /> Open MT4 session
          </a>
        </div>
      </section>

      <section className="px-4 py-12">
        <div className="mx-auto max-w-5xl">
          <div className="mb-7 text-center">
            <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900">Choose how to open MT4</h2>
            <p className="mt-2 text-sm text-slate-600">{isLiveReady
              ? 'Browser access requires your broker to provide and enable its official MT4 WebTerminal.'
              : 'Until your broker\'s MT4 WebTerminal is connected here, the browser panel below opens the free MetaQuotes MT4 demo — practice only, not your AxiTrades account. Your live MT4 login is issued when your account is activated with the partner broker; no activation code is emailed by AxiTrades.'}</p>
          </div>

          <div className="mb-5 rounded-3xl border border-[#ECE9E1] bg-white p-5 shadow-[0_10px_40px_rgba(19,19,22,0.06)] sm:p-6">
            <label htmlFor="mt4-server-select" className="mb-2 flex items-center gap-2 text-sm font-bold text-[#131316]"><Server className="h-4 w-4 text-[#E4002E]" aria-hidden="true" /> Select your assigned MT4 server</label>
            <p className="mb-3 text-xs leading-5 text-slate-500">Choose the exact server shown in your Axi welcome email or client portal. This configures the browser session; it does not create or activate a trading account.</p>
            <div className="relative">
              <select id="mt4-server-select" value={selectedServerName} onChange={(event) => setSelectedServerName(event.target.value)} disabled={serverListLoading || serverNames.length === 0} className="w-full appearance-none rounded-xl border border-[#ECE9E1] bg-white px-4 py-3.5 pr-11 text-sm font-semibold text-[#131316] shadow-sm transition-all duration-300 hover:border-[#E4002E]/40 focus:border-[#E4002E] focus:outline-none focus:ring-2 focus:ring-[#E4002E]/25 disabled:bg-slate-50">
              <option value="">{serverListLoading ? 'Loading available servers…' : 'Choose your assigned server'}</option>
              {serverNames.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            </div>
            {!serverListLoading && serverNames.length === 0 && <p className="mt-2 text-xs text-amber-700">No MT4 server list is configured. Contact support before signing in.</p>}
          </div>
          <MetaTraderTerminalPanel platform="MT4" terminalUrl={webTerminalUrl} serverName={serverName} selectedServerName={selectedServerName || null} onModeChange={setTerminalMode} />

          <div className="mb-7 text-center">
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">Or use the MetaTrader app</h2>
            <p className="mt-2 text-sm text-slate-600">Choose your device and use the official MetaQuotes download.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {DOWNLOADS.map(({ name, icon: Icon, href, detail }) => (
              <a key={name} href={href} target="_blank" rel="noopener noreferrer"
                className="group flex min-h-44 flex-col items-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#E4002E]/40 hover:shadow-lg">
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#E3000F]"><Icon className="h-6 w-6" /></span>
                <span className="text-lg font-black text-slate-900">{name}</span>
                <span className="mt-1 text-xs text-slate-500">{detail}</span>
                <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-bold text-[#E3000F]">Open MT4 <ArrowUpRight className="h-4 w-4" /></span>
              </a>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-slate-900"><ShieldCheck className="h-5 w-5 text-emerald-600" /><h3 className="font-black">Sign in with your existing broker account</h3></div>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Open the broker's official MT4 WebTerminal or the MetaTrader app.</li>
              <li>Select the exact trading server supplied by your broker.</li>
              <li>Enter your MT4 account number and trading password in the broker terminal or official app.</li>
            </ol>
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              AxiTrades does not receive or store your MetaTrader password. Your broker must support MT4 web trading and provide the correct server details.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3"><HelpCircle className="h-5 w-5 text-slate-500" /><span className="text-sm text-slate-700">Need help finding your broker server?</span></div>
            <button onClick={() => setView('support')} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">Contact support</button>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">AxiTrades Web Trader remains available separately in your dashboard. An MT4 account cannot be used to sign in to MT5.</p>
        </div>
      </section>
    </main>
  );
}
