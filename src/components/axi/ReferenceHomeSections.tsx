import { productRoutes } from '../../config/publicRoutes';
import { useState } from 'react';
import { ArrowUpRight, ArrowRight, Smartphone, ChartCandlestick, ChartNoAxesCombined, Copy } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import app from '../../assets/axi-reference/platform-app.webp';
import watchlist from '../../assets/axi-reference/watchlist.webp';
import copy from '../../assets/axi-reference/copy-app.webp';
import perps from '../../assets/axi-reference/perpetuals.webp';
import desktop from '../../assets/axi-official/axi_desktop_hero.jpg';
import indices from '../../assets/axi-official/axi_indices_scene.jpg';
import ai from '../../assets/images/axi_ai_signals_1784835914680.jpg';
import type { ViewType } from '../../types';

const products = [
  { label: 'CFDs', title: 'FX. Indices. Shares. One account.', body: 'One account across forex, indices, shares, commodities and ETFs. The instrument list, spreads and trading hours shown on this site are the ones this deployment actually has configured.', art: 'element_3_8a05f7dba7.webp', fallback: indices, button: 'Trade CFDs', view: 'cfds' as const },
  { label: 'Crypto perpetuals', title: 'Crypto futures that never expire.', body: 'Trade Bitcoin, Ethereum and altcoins with perpetual crypto futures: no expiry date and no wallet required. Up to 125:1 leverage with taker fees from 0.035%, using your existing Axi account.', art: 'element_4_9f6eba74a7.webp', fallback: perps, button: 'Trade Perpetuals', view: 'perpetuals' as const },
  { label: 'Spot crypto', title: 'Spot it. Buy it. Own it.', body: 'Buy, sell and hold real cryptocurrencies directly on the spot market with the Axi Trading Platform. No hidden charges, secure custody, 24/7 market access.', art: 'element_5_a097bc1fa7.webp', fallback: watchlist, button: 'Buy Crypto', view: 'spot' as const },
];

const platforms = [
  { icon: Smartphone, name: 'The Axi trading app', text: 'The Axi Trading Platform is a powerful app and web interface that work in perfect harmony. Monitor your positions in real time, access live market analysis and manage your trades all in one place.', image: app, features: ['Live analysis', 'Portfolio view', 'TradingView charts', 'Mobile'], cta: 'Download now' },
  { icon: ChartCandlestick, name: 'MetaTrader 4', text: 'Trade with confidence using the classic, reliable features. Take full advantage of the power of Autochartist and access WebTrader directly from your browser.', image: desktop, art: 'Desktop_3_adb20e26be.webp', features: ['Copy trading available', 'Autochartist'], cta: 'Download MT4' },
  { icon: ChartNoAxesCombined, name: 'MetaTrader 5', text: 'Go beyond the standard and elevate your strategy. Unlock advanced multi-asset charting, develop algorithmic trading strategies with Expert Advisors, and use custom indicators for in-depth analysis.', image: desktop, art: 'meta_trader_5_Desktop_8f3e32d1fc.webp', features: ['Copy trading available', 'Autochartist'], cta: 'Download MT5' },
  { icon: Copy, name: 'Axi Copy Trading', text: 'Follow and copy the strategies of experienced traders in real time. Download the Axi Copy Trading app* for iOS and Android and start copying top traders today.', image: copy, features: ['Link MT4', 'Link MT5'], cta: 'Start copy trading' },
];

const perpsCards: Array<[string, string, string, string]> = [
  ['Pre-IPO - Coming soon', 'Go long or short on premier private valuations before their stock exchange debut.', 'PO_CF_Ds_2089d7d97b.webp', ''],
  ['Shares', "Trade price movements in some of the world's most recognised companies, including NVIDIA, Apple, Tesla, Microsoft, Amazon, and Meta.", 'shares_trade_Fi_3840527f38.webp', 'Trade Share Perps'],
  ['Commodities', 'Trade perpetual contracts on global benchmark commodities, from precious and base metals to major energy markets.', 'Commodity_CF_Ds_d5aea0bd23.webp', 'Trade Commodity Perps'],
  ['ETFs', 'Access popular ETFs tracking major indices, regions, and market themes, including SPY, QQQ, IWM, as well as semiconductor-focused funds.', 'ETF_CF_Ds_1cfee956be.webp', 'Trade ETF Perps'],
  ['Crypto', 'Trade 150+ leveraged perpetual contracts across major digital assets, including Bitcoin, Ethereum, and Solana.', 'Cryptocurrency_CF_Ds_b16241d89b.webp', 'Trade Crypto'],
];

function ReferenceArt({ asset, fallback, alt = '' }: { asset?: string; fallback: string; alt?: string }) {
  // Keep a bundled fallback for presentations on networks that block the reference CDN.
  return <img key={asset ?? fallback} loading="lazy" src={asset ? `https://media.axiglobal.net/media/${asset}` : fallback} alt={alt} onError={event => { if (event.currentTarget.getAttribute('src') !== fallback) event.currentTarget.src = fallback; }} />;
}

function Trustpilot() {
  /* The reference renders this as one borderless inline row: the rating word,
     the green stars, the review count and the Trustpilot wordmark. */
  return (
    <a className="reference-trustpilot" href="https://www.trustpilot.com/review/axi.com?utm_medium=trustbox&utm_source=MicroCombo" target="_blank" rel="noopener noreferrer">
      <strong className="reference-trustpilot-word">Great</strong>
      <span className="reference-trustpilot-stars" aria-hidden="true">
        {[0, 1, 2, 3].map(i => <i key={i}>★</i>)}
        <i style={{ background: 'linear-gradient(90deg, #00B67A 10%, #E3E3E3 10%)' }}>★</i>
      </span>
      <span className="reference-trustpilot-copy"><b>4.1</b> out of 5 · <b>8,540</b> reviews on</span>
      <span className="reference-trustpilot-brand"><i aria-hidden="true">★</i> Trustpilot</span>
    </a>
  );
}

export function ReferenceHomeSections({ setView, openSignUp, signedIn = false }: { setView: (view: ViewType) => void; openSignUp: () => void; signedIn?: boolean }) {
  const [platform, setPlatform] = useState(0);
  const [product, setProduct] = useState(0);
  const active = platforms[platform];
  const reducedMotion = useReducedMotion();
  return <>
    <section className="reference-band reference-intro">
      <div className="home-shell reference-intro-center">
        <h2 className="home-heading" data-reveal="wipe">Trade <em>CFDs, Crypto and Forex</em> with a Global Online Broker</h2>
        <p className="reference-lede">*AxiTrader LLC (Company) is part of Axi (Group), which operates its business globally.</p>
        <Trustpilot />
        <div className="reference-intro-art"><ReferenceArt fallback={watchlist} alt="Axi trading app showing a CFD watchlist and account overview" /></div>
      </div>
      <div className="home-shell reference-metrics">
        {[['Execution', '29', 'ms'], ['Top liquidity providers', '20', '+'], ['Countries served', '100', '+'], ['Industry awards since 2021', '50', '+']].map(([label, value, unit]) => <div key={label}><span>{label}</span><strong>{value}<small>{unit}</small></strong></div>)}
        <p>*AxiTrader LLC is part of the Axi Group of Companies, which operates its business globally.</p>
      </div>
    </section>

    <section className="reference-band reference-products" aria-labelledby="products-title">
      <div className="home-shell">
        <p className="home-kicker" data-reveal="wipe">///Trading products</p>
        <h2 id="products-title" className="home-heading" data-reveal="wipe">CFDs, Crypto Perpetuals and <em>Spot Trading.</em> All in one account.</h2>
        <p className="reference-lede">CFDs and two ways to trade crypto under one roof. Trade perpetual futures or spot markets without switching accounts.</p>
        {!signedIn && <button type="button" className="home-button home-button-primary" onClick={openSignUp}>Open account <ArrowUpRight size={17} aria-hidden="true" /></button>}
        <div className="reference-product-grid" data-active={product}>
          {products.map((item, i) => <article key={item.label} data-reveal="scale" data-tilt="4" data-tone={['rose', 'slate', 'taupe'][i]} className={i === product ? 'is-active' : undefined}>
            {/* The art is a full-bleed backdrop; the copy sits on top of it in
                white, as on the reference's tinted photographic tiles. */}
            <ReferenceArt asset={item.art} fallback={item.fallback} />
            <div className="reference-product-body">
              <button type="button" className="home-kicker" aria-pressed={i === product} onClick={() => setProduct(i)}>///{item.label}</button>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </div>
            <a className="reference-product-cta" href={productRoutes[item.view]} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); setView(item.view); }}><span>{item.button}</span><ArrowUpRight size={17} aria-hidden="true" /></a>
          </article>)}
        </div>
        {!signedIn && <button type="button" className="home-button home-button-primary mt-8" onClick={openSignUp}>Open account <ArrowUpRight size={17} aria-hidden="true" /></button>}
      </div>
    </section>

    <section className="reference-band reference-platforms">
      <div className="home-shell">
        <p className="home-kicker" data-reveal="wipe">///Axi trading platforms</p>
        <h2 className="home-heading" data-reveal="wipe">Choose your platform. The Axi app, MT4, MT5 or Copy Trading.</h2>
        <p className="reference-lede">Your trading style deserves the right platform. Choose from the award-winning Axi trading app, MT4, MT5 or Axi Copy Trading.</p>
        <div className="reference-platform-switch" role="group" aria-label="Choose a platform">
          {platforms.map((item, i) => <button type="button" key={item.name} aria-pressed={platform === i} onClick={() => setPlatform(i)}><span className="platform-index" aria-hidden="true">0{i + 1}</span><item.icon size={16} aria-hidden="true" />{item.name}</button>)}
        </div>
        <div aria-live="polite"><AnimatePresence initial={false} mode="wait">
        <motion.div key={active.name} className="reference-platform-panel" initial={reducedMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reducedMotion ? undefined : { opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .24 }}>
          <ReferenceArt asset={active.art} fallback={active.image} alt={`${active.name} preview`} />
          <div><h3>{active.name}</h3><p>{active.text}</p><ul>{active.features.map(item => <li key={item}>{item}</li>)}</ul>
            <button type="button" onClick={() => setView('platforms')} className="home-button home-button-primary">{active.cta} <ArrowUpRight size={17} aria-hidden="true" /></button>
          </div>
        </motion.div>
        </AnimatePresence></div>
      </div>
    </section>

    <section id="home-perpetuals" tabIndex={-1} className="reference-band reference-perps scroll-mt-24">
      <div className="home-shell">
        <h2 className="home-heading">24/7 trading<br />with no expiry dates</h2>
        <div className="reference-perps-grid">{perpsCards.map(([name, text, image, button]) => <article key={name}><ReferenceArt asset={image} fallback={perps} /><h3>{name}</h3><p>{text}</p>{button && !signedIn && <button type="button" className="reference-link" onClick={openSignUp}>{button} <ArrowUpRight size={17} aria-hidden="true" /></button>}</article>)}</div>
        <button type="button" className="reference-link mt-6" onClick={() => setView('perpetuals')}>Explore perps <ArrowUpRight size={17} aria-hidden="true" /></button>
      </div>
    </section>

    <section className="reference-band reference-select">
      <div className="home-shell reference-split">
        <div>
          <p className="home-kicker">///AXI SELECT</p>
          <h2 className="home-heading">Free funded trader program with up to $1 million in capital</h2>
          <p className="reference-lede">Join for free, trade on a live account from day one and progress through six stages as your Edge Score grows. Reach Pro M and you'll be trading up to $1,000,000 of our capital and keeping up to 80% of your profits.*</p>
          <button type="button" onClick={() => setView('select')} className="home-button home-button-primary">Join Axi Select <ArrowUpRight size={17} aria-hidden="true" /></button>
        </div>
        <div className="reference-select-steps">{[
          ['Open live account', 'Free to join with no registration or membership fees. Deposit from $500 to get started.'],
          ['Build your Edge Score', 'Your personalised Edge Score measures skill, consistency, risk management and experience as you trade.'],
          ['Get funded', "Progress from Seed to Pro M across six stages and trade up to $1,000,000 of Axi's capital.*"],
        ].map(([title, text], i) => <article className="reference-cut" key={title}>
          <h3>{title}</h3><p>{text}</p>
          {i < 2 && <ReferenceArt asset={i === 0 ? 'Frame_2147204759_67ebe9d7e9.webp' : 'Frame_2147204760_ab5d7b0d65.webp'} fallback={i === 0 ? app : watchlist} />}
          {/* The reference's "Get funded" card carries a stat strip above the
              CTA (80% profit share, 40K+ active traders, $0 entry fee) and a
              full-width arrow-ended button. */}
          {i === 2 && <>
            <ul className="reference-select-chips">
              <li>80% profit share</li>
              <li>40K+ active traders</li>
              <li>$0 entry fee</li>
            </ul>
            <button type="button" className="reference-select-cta" onClick={() => setView('select')}>
              <span>Join Axi Select</span><ArrowRight size={17} aria-hidden="true" />
            </button>
          </>}
        </article>)}</div>
      </div>
      <div className="home-shell">
        <div className="reference-select-stats">
          {[['$0', 'entry fee'], ['$1M', 'max funding'], ['80%', 'profit share'], ['40K+', 'active traders']].map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}
        </div>
        <p className="reference-select-footnote">*The Axi Select program is only available to clients of AxiTrader LLC. CFDs carry a high risk of investment loss.</p>
      </div>
    </section>

    <section className="reference-band reference-ai"><div className="home-shell reference-split">
      <div><p className="home-kicker">///mcp</p><h2 className="home-heading">Your MT5 account, connected to Claude</h2><p className="reference-lede">Connect your MT5 account directly to Claude through the Axi MCP integration. Check live prices, view your positions, and open or close trades via our AI integration.</p><button type="button" onClick={() => setView('tools')} className="home-button home-button-primary">Learn more <ArrowUpRight size={17} aria-hidden="true" /></button></div>
      <ReferenceArt asset="IMG_Slot_79934c186e.webp" fallback={ai} />
    </div></section>
  </>;
}
