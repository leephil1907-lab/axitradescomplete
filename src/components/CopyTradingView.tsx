import { useEffect, useState } from 'react';
import { TRADING_PLATFORMS } from '../config/tradingPlatforms';
import { Users, ShieldCheck, TrendingUp, ArrowRight, Layers, Loader2 } from 'lucide-react';

type Trader = {
  id: string;
  name: string;
  strategy: string;
  risk: string;
  performance?: number;
  copiers?: number;
  rank?: number;
};

/**
 * Public Copy Trading landing page.
 * Provider data comes from the production /api/leaderboard endpoint only —
 * when it returns nothing we show an honest empty state, never fabricated performance.
 */
export default function CopyTradingView({ setView }: { setView?: (view: string) => void }) {
  const [linkedPlatform, setLinkedPlatform] = useState<'MT4' | 'MT5' | null>(null);
  const [selectedTrader, setSelectedTrader] = useState<Trader | null>(null);
  const [followedTraders, setFollowedTraders] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('axi-followed-copy-traders');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
    } catch { return []; }
  });
  const toggleFollow = (id: string) => {
    setFollowedTraders((prev) => {
      const next = prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id];
      try { localStorage.setItem('axi-followed-copy-traders', JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };
  const [traders, setTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/leaderboard')
      .then(r => (r.ok ? r.json() : null))
      .then((j: any) => {
        if (cancelled) return;
        const list: any[] = Array.isArray(j?.traders) ? j.traders : [];
        setTraders(
          list.map(t => ({
            id: String(t.id ?? t.rank ?? ''),
            name: String(t.name ?? 'Strategy provider'),
            strategy: String(t.strategy ?? t.assetFocus ?? 'Multi-asset strategy'),
            risk: typeof t.riskScore === 'number' ? `${t.riskScore}/10` : '—',
            performance: typeof t.roiYear === 'number' ? t.roiYear : undefined,
            copiers: typeof t.copiers === 'number' ? t.copiers : undefined,
            rank: typeof t.rank === 'number' ? t.rank : undefined,
          }))
        );
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setTraders([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const platform = linkedPlatform === 'MT4' ? TRADING_PLATFORMS.mt4 : linkedPlatform === 'MT5' ? TRADING_PLATFORMS.mt5 : null;

  const steps = [
    { n: '01', title: 'Link your account', body: 'Connect a real MT4 or MT5 trading account — copying never starts before a provider is linked.' },
    { n: '02', title: 'Choose a provider', body: 'Compare verified strategy profiles, risk scores and drawdown before you commit.' },
    { n: '03', title: 'Allocate & track', body: 'Set your allocation, mirror trades as they execute, and pause any time from your dashboard.' },
  ];

  const faqs = [
    { q: 'Do I need an account to browse providers?', a: 'Browsing is open. Linking a platform and allocating to a provider requires a logged-in trading account.' },
    { q: 'Where does performance data come from?', a: 'Every profile is loaded from the live leaderboard service. If the service has no providers, this page shows an empty state instead of numbers.' },
    { q: 'Can I stop copying?', a: 'Yes. Allocations can be reviewed and stopped from the copy-trading panel in your dashboard at any time.' },
  ];

  return (
    <div className="bg-[#0B0D14] min-h-screen text-white">
      {/* Hero */}
      <section className="home-shell pt-12 md:pt-16 pb-10">
        <span className="inline-block text-[#E3000F] bg-[#E3000F]/15 border border-[#E3000F]/30 text-[11px] font-black tracking-[0.18em] uppercase px-3 py-1.5 rounded-full">Copy trading</span>
        <h1 className="mt-4 text-3xl md:text-5xl font-medium tracking-tight">Follow verified strategies</h1>
        <p className="mt-4 max-w-2xl text-sm md:text-base text-white/70 leading-7">
          Connect an MT4 or MT5 account, pick a provider from the live leaderboard and mirror their trades with your own risk limits. Performance is shown only when it comes from the real trading service.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => document.getElementById('copy-platforms')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className="bg-[#E3000F] hover:bg-red-600 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
          >
            Link your platform
          </button>
          <button
            type="button"
            onClick={() => document.getElementById('copy-providers')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="border border-white/25 hover:border-white/60 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
          >
            Browse providers
          </button>
        </div>

        {/* Stat strip — live count from the leaderboard service */}
        <dl className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
            <dt className="text-[10px] font-black uppercase tracking-widest text-white/50 flex items-center gap-2"><Users className="h-3.5 w-3.5" aria-hidden="true" /> Live providers</dt>
            <dd className="mt-2 text-2xl font-black">{loading ? '…' : String(traders.length)}</dd>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
            <dt className="text-[10px] font-black uppercase tracking-widest text-white/50 flex items-center gap-2"><Layers className="h-3.5 w-3.5" aria-hidden="true" /> Platforms</dt>
            <dd className="mt-2 text-2xl font-black">MT4 &amp; MT5</dd>
          </div>
          <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
            <dt className="text-[10px] font-black uppercase tracking-widest text-white/50 flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Execution model</dt>
            <dd className="mt-2 text-2xl font-black">Mirror</dd>
          </div>
        </dl>
      </section>

      {/* How it works */}
      <section className="home-shell pb-10">
        <h2 className="text-lg md:text-xl font-black uppercase tracking-wide">How copying works</h2>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {steps.map(step => (
            <div key={step.n} className="rounded-2xl bg-white/5 border border-white/10 p-5">
              <span className="text-[#E3000F] text-xs font-black tracking-widest">{step.n}</span>
              <p className="mt-2 text-sm font-black uppercase tracking-wide">{step.title}</p>
              <p className="mt-2 text-xs text-white/60 leading-5">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Platform linking */}
      <section id="copy-platforms" className="home-shell pb-10 scroll-mt-28">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/50">Step 1</p>
              <h2 className="mt-2 text-xl font-semibold">Link your trading platform</h2>
              <p className="mt-2 max-w-2xl text-sm text-white/60">
                Open your MT4 or MT5 session to manage your trading account, then return here to follow traders.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setLinkedPlatform('MT4'); setView?.('mt4'); }} className={`rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${linkedPlatform === 'MT4' ? 'bg-white text-black' : 'border border-white/15 text-white'}`}>Open MT4</button>
              <button onClick={() => { setLinkedPlatform('MT5'); setView?.('mt5'); }} className={`rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer ${linkedPlatform === 'MT5' ? 'bg-white text-black' : 'border border-white/15 text-white'}`}>Open MT5</button>
            </div>
          </div>
        </div>

        {platform && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.02] p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">{platform.name} selected</p>
                <p className="mt-1 text-xs text-white/50">Sign in through your dashboard to finish connecting this account to a provider.</p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Providers */}
      <section id="copy-providers" className="home-shell pb-12 scroll-mt-28">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-black uppercase tracking-wide">Strategy providers</h2>
            <p className="mt-1 text-xs text-white/50">Loaded live from the leaderboard service — no synthetic performance.</p>
          </div>
          <span className="text-[11px] font-black uppercase tracking-widest text-white/40 flex items-center gap-2">
            <TrendingUp className="h-4 w-4" aria-hidden="true" /> {loading ? 'Loading' : `${traders.length} live`}
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {loading ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-dashed border-white/15 p-10 text-center text-white/60 flex items-center justify-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Loading live providers…
            </div>
          ) : traders.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-dashed border-white/15 p-10 text-center">
              <p className="text-sm font-semibold text-white">No live copy-trading providers available</p>
              <p className="mt-2 text-sm text-white/50">Trader profiles will appear here when the production copy-trading provider is connected. No fabricated performance data is displayed.</p>
            </div>
          ) : traders.map((trader) => (
            <button key={trader.id} onClick={() => setSelectedTrader(trader)} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-left transition hover:border-white/25 cursor-pointer">
              <div className="flex items-center justify-between gap-4">
                <span className="font-semibold text-white">{trader.name}</span>
                <span className="text-xs text-white/50">{typeof trader.rank === 'number' ? `#${trader.rank}` : 'Live'}</span>
              </div>
              <p className="mt-2 text-sm text-white/55">{trader.strategy}</p>
              <p className="mt-4 text-xs text-white/45">Risk score: {trader.risk}</p>
              {typeof trader.performance === 'number' && <p className="mt-1 text-sm text-white">ROI (year): {trader.performance}%</p>}
              {typeof trader.copiers === 'number' && <p className="mt-1 text-xs text-white/45">{trader.copiers} copier{trader.copiers === 1 ? '' : 's'}</p>}
              {followedTraders.includes(trader.id) && <p className="mt-1 text-xs font-semibold text-[#FFCC00]">Following</p>}
            </button>
          ))}
        </div>

        {selectedTrader && (
          <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#E4002E] to-[#FF7A00] text-sm font-black text-white" aria-hidden="true">
                  {selectedTrader.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'}
                </span>
                <div>
                  <p className="font-semibold text-white">{selectedTrader.name}</p>
                  <p className="text-xs text-white/50">{selectedTrader.strategy}</p>
                </div>
              </div>
              <button onClick={() => setSelectedTrader(null)} className="rounded-lg border border-white/15 px-4 py-2 text-sm text-white cursor-pointer">Close</button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {typeof selectedTrader.performance === 'number' && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Return (year)</p>
                  <p className="mt-1 text-base font-black text-white">{selectedTrader.performance}%</p>
                </div>
              )}
              {typeof selectedTrader.copiers === 'number' && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Copiers</p>
                  <p className="mt-1 text-base font-black text-white">{selectedTrader.copiers}</p>
                </div>
              )}
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Risk score</p>
                <p className="mt-1 text-base font-black text-white">{selectedTrader.risk}</p>
              </div>
              {typeof selectedTrader.rank === 'number' && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">Leaderboard rank</p>
                  <p className="mt-1 text-base font-black text-white">#{selectedTrader.rank}</p>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setView?.(linkedPlatform === 'MT4' ? 'mt4' : 'mt5')}
                className="rounded-xl bg-[#FFCC00] px-5 py-3 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-sm transition hover:bg-[#F6CB3C] cursor-pointer"
              >
                Copy trades
              </button>
              <button
                type="button"
                onClick={() => toggleFollow(selectedTrader.id)}
                aria-pressed={followedTraders.includes(selectedTrader.id)}
                className={`rounded-xl border px-5 py-3 text-[11px] font-black uppercase tracking-wider transition cursor-pointer ${followedTraders.includes(selectedTrader.id) ? 'border-[#FFCC00]/60 bg-[#FFCC00]/10 text-[#FFCC00]' : 'border-white/20 bg-transparent text-white hover:border-white/40'}`}
              >
                {followedTraders.includes(selectedTrader.id) ? 'Following' : 'Follow'}
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-white/50">
              {linkedPlatform
                ? `Your ${linkedPlatform} account is linked — open the ${linkedPlatform} session to start copying with your own risk limits.`
                : 'Connect your MT4 or MT5 account first, then open the session to start copying this trader with your own risk limits.'} Performance is loaded live from the leaderboard service.
            </p>
          </div>
        )}
      </section>

      {/* FAQ */}
      <section className="home-shell pb-16">
        <h2 className="text-lg md:text-xl font-black uppercase tracking-wide">Questions</h2>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          {faqs.map(item => (
            <div key={item.q} className="rounded-2xl bg-white/5 border border-white/10 p-5">
              <p className="text-sm font-black">{item.q}</p>
              <p className="mt-2 text-xs text-white/60 leading-5">{item.a}</p>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setView?.('accounts')}
          className="mt-8 inline-flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#E3000F] hover:gap-3 transition-all cursor-pointer"
        >
          Open an account to start copying <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
