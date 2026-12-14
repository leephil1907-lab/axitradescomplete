import PageHero from './axi/PageHero';
import platformArt from '../assets/axi-official/axi_desktop_hero.jpg';
import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, BarChart3, Check, Globe2, Laptop, Monitor, Smartphone } from 'lucide-react';
import { TRADING_PLATFORMS } from '../config/tradingPlatforms';
import { PLATFORM_PAGES, type PlatformSlug } from '../config/sectionRoutes';

const platformCards = [
  { key: 'mt4' as const, eyebrow: 'CLASSIC FOREX PLATFORM', title: 'MetaTrader 4', description: 'A familiar multi-device trading terminal with charting, Expert Advisors and browser access through WebTrader.', features: ['Desktop trading terminal', 'Expert Advisors & custom indicators', 'MT4 WebTrader access'], icon: Monitor, image: TRADING_PLATFORMS.mt4.logoUrl, accent: 'from-[#15191f] to-[#05070a]' },
  { key: 'mt5' as const, eyebrow: 'MULTI-ASSET PLATFORM', title: 'MetaTrader 5', description: 'Advanced multi-asset trading with deeper market tools, automation and professional charting.', features: ['Multi-asset trading', 'Advanced technical tools', 'Expert Advisors & automation'], icon: BarChart3, image: TRADING_PLATFORMS.mt5.logoUrl, accent: 'from-[#101820] to-[#05070a]' },
  { key: 'webTrader' as const, eyebrow: 'BROWSER TRADING', title: 'Axi Web Trading Platform', description: 'Trade from your browser with a modern web experience designed to keep analysis, positions and account management close at hand.', features: ['No desktop installation', 'Browser-based access', 'TradingView-powered charting on Axi platform'], icon: Globe2, image: TRADING_PLATFORMS.webTrader.logoUrl, accent: 'from-[#1a1113] to-[#05070a]' }
];

export default function PlatformsView({ onViewMarkets, setView, navigate }: { onViewMarkets: () => void; setView: (view: string) => void; navigate?: (path: string) => void }) {
  return (
    <div className="site-editorial-page min-h-screen">
      <PageHero label="Trading platforms" title="Choose your platform." description="Explore MetaTrader 4, MetaTrader 5 and the Axi web trading experience. Availability depends on your account permissions." image={platformArt}>
        <a className="home-button home-button-primary" href="#platform-comparison">Compare platforms</a>
      </PageHero>

      {navigate && (
        <section className="home-shell py-10">
          <p className="home-kicker"><span aria-hidden="true">/// </span>PLATFORM GUIDES</p>
          <h2 className="home-heading">Everything on each platform</h2>
          <div className="section-link-grid">
            {(Object.keys(PLATFORM_PAGES) as PlatformSlug[]).map(slug => (
              <a
                key={slug}
                className="section-link-tile reference-cut"
                data-spa="true"
                href={PLATFORM_PAGES[slug].path}
                onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(PLATFORM_PAGES[slug].path); }}
              >
                <span className="section-link-tile-title">{PLATFORM_PAGES[slug].name}</span>
                <span className="section-link-tile-sub">{PLATFORM_PAGES[slug].short}</span>
                <ArrowUpRight size={18} aria-hidden="true" className="section-link-tile-arrow" />
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-5 pt-10 sm:px-8 lg:px-10">
        <motion.div initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} className="overflow-hidden rounded-[28px] bg-[#090b0f] text-white">
          <div className="grid gap-8 p-8 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
            <div>
              <span className="text-[10px] font-black tracking-[.18em] text-[#FFD250]">ONE ACCOUNT, EVERY SCREEN</span>
              <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Multiple Devices. One Account.</h2>
              <p className="mt-4 max-w-xl text-sm leading-6 text-slate-300">Trade seamlessly on desktop, mobile and tablet — your watchlists, charts and account access follow you across every device you sign in on.</p>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {['Advanced charting on every device', 'One-click trading from the terminal', 'Browser access with no install', 'Push-ready MT4 & MT5 mobile apps'].map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-200"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E3000F]" aria-hidden="true" />{item}</li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-3 gap-4">
              {[
                { icon: Monitor, label: 'Desktop', note: 'MT4 / MT5 terminal' },
                { icon: Smartphone, label: 'Mobile', note: 'iOS & Android apps' },
                { icon: Laptop, label: 'Browser', note: 'WebTrader, no install' },
              ].map(device => {
                const DeviceIcon = device.icon;
                return (
                  <div key={device.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-center">
                    <DeviceIcon className="mx-auto h-7 w-7 text-white" aria-hidden="true" />
                    <p className="mt-3 text-sm font-black">{device.label}</p>
                    <p className="mt-1 text-[11px] leading-4 text-slate-400">{device.note}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </section>

      <section id="platform-comparison" tabIndex={-1} className="home-shell scroll-mt-24 py-12 lg:py-16">
        <div className="grid gap-6 lg:grid-cols-3">
          {platformCards.map((platform, index) => {
            const Icon = platform.icon;
            return (
              <motion.article key={platform.key} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: index * .08 }} whileHover={{ y: -7 }} className="group overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_18px_55px_rgba(15,23,42,.08)] dark:border-white/10 dark:bg-[#0b0d11] dark:shadow-none">
                <div className={`relative h-56 overflow-hidden bg-gradient-to-br ${platform.accent}`}>
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_25%,rgba(227,0,15,.22),transparent_30%)]" />
                  <img src={platform.image} alt={`${platform.title} visual`} loading="lazy" className="absolute inset-0 h-full w-full object-contain p-10 opacity-90 transition duration-500 group-hover:scale-105" />
                  <div className="absolute left-5 top-5 rounded-xl border border-white/10 bg-black/35 p-2.5 text-white backdrop-blur"><Icon className="h-5 w-5" /></div>
                </div>
                <div className="p-7">
                  <div className="text-[10px] font-black tracking-[.18em] text-brand-red">{platform.eyebrow}</div>
                  <h2 className="mt-2 text-2xl font-black tracking-tight">{platform.title}</h2>
                  <p className="mt-3 min-h-[72px] text-sm leading-6 text-slate-600 dark:text-slate-400">{platform.description}</p>
                  <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm dark:border-white/10">{platform.features.map(feature => <li key={feature} className="flex gap-3"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-red" />{feature}</li>)}</ul>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => setView(platform.key === 'webTrader' ? 'webtrade' : platform.key)} className="home-button home-button-primary">Open {platform.title.replace('Axi Web Trading Platform', 'WebTrader')} <ArrowUpRight size={17} aria-hidden="true" /></button>
                    <button type="button" onClick={onViewMarkets} className="home-button reference-outline">View markets</button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 lg:px-10">
        <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} className="rounded-[28px] bg-[#090b0f] p-8 text-white sm:p-10">
          <div className="max-w-3xl"><span className="text-[10px] font-black tracking-[.18em] text-[#FFD250]">LIVE ACCOUNT ACCESS</span><h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Production means no simulated execution.</h2><p className="mt-4 text-sm leading-6 text-slate-300">AxiTrades will only display orders, fills, positions and prices returned by configured production services. Until a real execution integration is connected, this page remains a platform launcher rather than pretending that local orders are live.</p></div>
        </motion.div>
      </section>
    </div>
  );
}
