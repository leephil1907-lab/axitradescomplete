import { useState } from 'react';
import { ArrowUpRight, Download, KeyRound, LogIn, Monitor, Server, ShieldCheck, Globe, HelpCircle, Smartphone, Wallet } from 'lucide-react';
import MetaTraderTerminalPanel, { resolveServerName, resolveWebTerminalUrl, useMetaTraderServerName, type WebTerminalMode } from './MetaTraderTerminalPanel';

interface MT5SessionProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  setView: (view: string) => void;
}

const DOWNLOADS = [
  { name: 'Android', icon: Smartphone, href: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader5', detail: 'Google Play · MetaQuotes' },
  { name: 'iPhone / iPad', icon: Smartphone, href: 'https://apps.apple.com/app/metatrader-5/id413251709', detail: 'App Store · MetaQuotes' },
  { name: 'Windows / Mac', icon: Monitor, href: 'https://www.metatrader5.com/en/download', detail: 'Official MetaTrader website' },
];

const webTerminalUrl = resolveWebTerminalUrl(import.meta.env.VITE_MT5_WEB_TERMINAL_URL);
const buildTimeServerName = resolveServerName(import.meta.env.VITE_MT5_SERVER_NAME);

export default function MT5Session({ setView }: MT5SessionProps) {
  const serverName = useMetaTraderServerName('MT5', buildTimeServerName);
  // The embedded terminal's resolved mode decides the page copy: until the
  // partner-broker terminal is configured the widget is MetaQuotes' free
  // demo, and promising issued-login sign-in would mislead customers into
  // waiting for an activation email that never comes.
  const [terminalMode, setTerminalMode] = useState<WebTerminalMode>('demo');
  const isLiveReady = terminalMode === 'partner' || terminalMode === 'custom';
  const steps = [
    {
      icon: KeyRound,
      title: 'Use an existing MT5 account',
      body: isLiveReady
        ? `The WebTerminal is configured for the MT5 server ${serverName || 'provided by your broker'}. Sign in with an existing broker-issued MT5 login. AxiTrades does not currently provision new broker accounts from this page.`
        : 'The browser terminal currently opens MetaQuotes’ free practice demo. For a live account, obtain MT5 login credentials directly from your broker, then sign in inside the official MT5 app or WebTerminal.',
    },
    {
      icon: Download,
      title: 'Download the official MT5 app',
      body: 'Install MetaTrader 5 from MetaQuotes for desktop or mobile using the official downloads below.',
    },
    {
      icon: Server,
      title: 'Select your broker server',
      body: serverName
        ? <>In the MT5 app, add your account and select the server <strong>“{serverName}”</strong>.</>
        : 'In the MT5 app, add your account and select the AxiTrades MT5 server shown with your account credentials.',
    },
    {
      icon: LogIn,
      title: 'Sign in inside MT5',
      body: 'Enter your AxiTrades-issued MT5 login and password in the app or WebTerminal only — never on AxiTrades.',
    },
  ];
  return (
    <main className="fade-in min-h-screen bg-[#FAF6EE]">
      <section className="relative overflow-hidden border-b border-[#ECE9E1] bg-[#FAF6EE] px-4 py-16 text-center">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#E4002E]/10 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -left-24 bottom-0 h-56 w-56 rounded-full bg-[#E4002E]/5 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#E4002E]/25 bg-white px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#B51632] shadow-sm">
            <Globe className="h-4 w-4" /> MetaTrader 5 · via AxiTrades&apos; partner broker
          </div>
          <h1 className="mb-4 text-3xl font-black uppercase tracking-tight text-[#131316] md:text-5xl">Connect to <span className="text-[#E4002E]">MetaTrader 5</span></h1>
          <p className="mx-auto max-w-2xl text-base leading-7 text-slate-600 md:text-lg">
            Use the hosted WebTerminal or official MT5 app with an existing broker-issued login. AxiTrades can link an existing MT5 demo account to Axi AI Trader, but new broker account creation is not currently provisioned inside this website.
          </p>
          <a href="#mt5-terminal-session" onClick={() => window.dispatchEvent(new CustomEvent('axi:open-mt-session', { detail: 'MT5' }))} className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#E4002E] px-6 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition hover:bg-[#B51632]">
            <Globe className="h-4 w-4" /> Open MT5 in your browser
          </a>
        </div>
      </section>

      <section className="px-4 py-12">
        <div className="mx-auto max-w-5xl">
          <div className="mb-7 text-center">
            <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900">How AxiTrades MT5 works</h2>
            <p className="mt-2 text-sm text-slate-600">Four steps from AxiTrades account to MT5 terminal.</p>
          </div>
          <div className="mb-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ icon: Icon, title, body }, index) => (
              <div key={title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#E3000F]"><Icon className="h-5 w-5" /></span>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">Step {index + 1}</p>
                <h3 className="mt-1 text-base font-black text-slate-900">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">{body}</p>
              </div>
            ))}
          </div>

          <div className="mb-7 text-center">
            <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900">{isLiveReady ? 'Open the configured MT5 WebTerminal' : 'Try the free MT5 demo terminal'}</h2>
            <p className="mt-2 text-sm text-slate-600">{isLiveReady
              ? `The terminal is restricted to the configured server ${serverName || 'shown by your broker'}. Use an existing MT5 login issued by that broker.`
              : 'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not a funded AxiTrades trading account.'}</p>
          </div>

          <MetaTraderTerminalPanel platform="MT5" terminalUrl={webTerminalUrl} serverName={serverName} onModeChange={setTerminalMode} />

          <div className="mb-7 text-center">
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">Or use the official MT5 app</h2>
            <p className="mt-2 text-sm text-slate-600">Choose your device and use the official MetaQuotes download.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {DOWNLOADS.map(({ name, icon: Icon, href, detail }) => (
              <a key={name} href={href} target="_blank" rel="noopener noreferrer"
                className="group flex min-h-44 flex-col items-start rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#E4002E]/40 hover:shadow-lg">
                <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-[#E3000F]"><Icon className="h-6 w-6" /></span>
                <span className="text-lg font-black text-slate-900">{name}</span>
                <span className="mt-1 text-xs text-slate-500">{detail}</span>
                <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-bold text-[#E3000F]">Open MT5 <ArrowUpRight className="h-4 w-4" /></span>
              </a>
            ))}
          </div>

          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-slate-900"><Wallet className="h-5 w-5 text-[#E3000F]" /><h3 className="font-black">MT5 account and AxiTrades balance are separate</h3></div>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Your MT5 login and trading account are issued and managed by the broker whose server you select. AxiTrades does not create broker logins from this page. Card payments received through Stripe are separate and do not automatically fund an MT5 account.
            </p>
          </div>

          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 text-slate-900"><ShieldCheck className="h-5 w-5 text-emerald-600" /><h3 className="font-black">Sign in securely inside MetaTrader</h3></div>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>Open the MT5 WebTerminal above or the official MetaTrader app.</li>
              <li>{serverName ? <>Select the server <strong>“{serverName}”</strong>.</> : 'Select the AxiTrades MT5 server shown with your account credentials.'}</li>
              <li>Enter your AxiTrades-issued MT5 login and trading password in MetaTrader only.</li>
            </ol>
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              AxiTrades never receives or stores your MetaTrader password. If anyone asks you to enter your MT5
              password on a website other than the official terminal, do not proceed.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="min-w-0">
              <h3 className="font-black text-slate-900">Connect this account to Axi AI Trader</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">Link an existing MT5 demo account and authorize it yourself. Automated MT5 execution is restricted to demo accounts.</p>
            </div>
            <button type="button" onClick={() => setView('bot')} className="rounded-xl bg-[#E4002E] px-4 py-2 text-sm font-bold text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#B51632]">Open AI Trader</button>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3"><HelpCircle className="h-5 w-5 text-slate-500" /><span className="text-sm text-slate-700">{isLiveReady ? 'Need your MT5 server or login details?' : 'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.'}</span></div>
            <button onClick={() => setView('support')} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">Contact support</button>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">AxiTrades Web Trader remains available separately in your dashboard. MT4 and MT5 logins are separate — use the credentials for the platform you open.</p>
        </div>
      </section>
    </main>
  );
}
