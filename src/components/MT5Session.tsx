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
      title: isLiveReady ? 'Your MT5 login is issued by AxiTrades' : 'Your live MT5 login comes with activation',
      body: isLiveReady
        ? 'AxiTrades partners with an MT5 broker / white-label provider, so your MT5 trading credentials come with your AxiTrades account — no separate broker sign-up.'
        : 'AxiTrades partners with an MT5 broker / white-label provider. When your live MT5 account is activated, your MT5 login and server are issued for your AxiTrades account — no separate broker sign-up, and no activation code is emailed by AxiTrades. Until then, the browser terminal below is a free practice demo.',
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
    <main className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 px-4 py-16 text-center">
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white/80">
            <Globe className="h-4 w-4" /> MetaTrader 5 · via AxiTrades&apos; partner broker
          </div>
          <h1 className="mb-4 text-3xl font-black uppercase tracking-tight text-white md:text-5xl">MT5 with your <span className="text-[#E3000F]">AxiTrades</span> account</h1>
          <p className="mx-auto max-w-2xl text-base leading-7 text-slate-300 md:text-lg">
            {isLiveReady
              ? 'Your MT5 login is issued by AxiTrades through our partner MT5 broker. Download the official MT5 app, select your server and sign in — your password is entered only inside MetaTrader, never on AxiTrades.'
              : 'Try the free MT5 demo in your browser below. When your live MT5 account is activated with our partner broker, you will sign in here with the login issued for your AxiTrades account — your password is entered only inside MetaTrader, never on AxiTrades.'}
          </p>
          <a href="#mt5-terminal-session" onClick={() => window.dispatchEvent(new CustomEvent('axi:open-mt-session', { detail: 'MT5' }))} className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-6 py-3 text-sm font-bold text-white hover:bg-red-700">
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
            <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900">{isLiveReady ? 'Open MT5 in your browser' : 'Try the free MT5 demo terminal'}</h2>
            <p className="mt-2 text-sm text-slate-600">{isLiveReady
              ? 'WebTrader via our partner broker — sign in with your AxiTrades-issued MT5 login.'
              : 'Practice trading on MetaQuotes demo servers — no download, no sign-up. This demo is not your AxiTrades account.'}</p>
          </div>

          <MetaTraderTerminalPanel platform="MT5" terminalUrl={webTerminalUrl} serverName={serverName} onModeChange={setTerminalMode} />

          <div className="mb-7 text-center">
            <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">Or use the official MT5 app</h2>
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
            <div className="flex items-center gap-2 text-slate-900"><Wallet className="h-5 w-5 text-[#E3000F]" /><h3 className="font-black">Account management &amp; funding stay with AxiTrades</h3></div>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              AxiTrades connects your account management and funding to the partner broker&apos;s infrastructure:
              deposits, withdrawals and account settings run through the same AxiTrades funding flow, and your
              MT5 login {isLiveReady ? 'is issued with your AxiTrades account' : 'is issued with your AxiTrades account when your live account is activated'}.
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
            <div className="flex items-center gap-3"><HelpCircle className="h-5 w-5 text-slate-500" /><span className="text-sm text-slate-700">{isLiveReady ? 'Need your MT5 server or login details?' : 'Waiting for your live MT5 login? It is issued when your account is activated with our partner broker — contact support to check your status.'}</span></div>
            <button onClick={() => setView('support')} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700">Contact support</button>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">AxiTrades Web Trader remains available separately in your dashboard. MT4 and MT5 logins are separate — use the credentials for the platform you open.</p>
        </div>
      </section>
    </main>
  );
}
