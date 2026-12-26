import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { useSiteCMS } from '../hooks/useSiteCMS';
import type { MarketQuote, ViewType } from '../types';
import ManCityImage from '../assets/images/mancity_dpworld_partnership_1786474036247.jpg';
import HeroSlideshow from './axi/HeroSlideshow';
import MarketRibbon from './axi/MarketRibbon';
import { ReferenceHomeSections } from './axi/ReferenceHomeSections';
import AssetBrandLogo from './AssetBrandLogo';
import { marketInstrument, marketQuote } from '../lib/market';
import { formatChange, formatPrice } from '../lib/quoteDisplay';
import portrait from '../assets/axi-official/campaign-portrait.jpg';

const insights = [
  ['What is agentic trading? AI trading agents explained', 'agentic_trading_preview_b7b317bd52.webp', 'Learn what agentic trading is, how AI trading agents differ from bots, and what to check before granting access to account data or trading tools.', 'Alex Macris'],
  ['Axi Expands Perpetual Futures Offering into Traditional Markets', 'clock_24_7_trading_pr_7b743b9d90.webp', 'Axi brings 24/7 perpetual futures on traditional assets to the Axi Trading Platform and MT5, with no expiry dates and transparent funding rates.', 'Axi Team'],
  ['AI Trading: what it is, how it works, and what you need to know', 'what_is_ai_trading_preview_8f44b88979.webp', 'Learn what AI trading is, how it works, and how traders use it for research, analysis and automation. Explore its benefits, risks and human oversight.', 'Alex Macris'],
  ['What is MCP in trading? Connecting AI to your trading platform', 'mcp_trading_preview_ae7b6361dc.webp', 'MCP in trading explained: how Model Context Protocol connects AI assistants like Claude to MT5, with example prompts, setup steps and key risks.', 'Alex Macris'],
  ['Axi Launches MCP Integration Connecting MT5 Accounts to Claude', 'mobile_trading_chart_claude_a3f29e234b.webp', "Axi's new MCP integration connects eligible MT5 accounts to Claude, enabling live account data, position management and trade execution via AI.", 'Axi Team'],
  ['What is trading and how does it work?', 'axi_trading_platform_user_interface_f61b709232.webp', 'Learn what trading is, how it works, and how it differs from investing. Explore financial markets, trading styles, practical examples, costs and risks.', 'Axi Team'],
  ['Axi refreshes its brand identity with the launch of a new website', 'thumb_Axi_brand_refresh_announcement_fa16545232.webp', 'Axi, a global online trading broker, today announces the launch of its refreshed brand identity, including a new website.', 'Axi Team'],
  ['Axi Announces DP World Tour Partnership', 'dp_158e5a9352.webp', "Axi, a leading global online broker, is proud to announce its new partnership with the DP World Tour, becoming the Tour's Official Online Trading Partner!", 'Axi Team'],
  ['Bitcoin Price Predictions: 2026 to 2050', 'Bitcoin_7e676622f0.webp', 'Learn everything you need to know about Bitcoin (BTC) price predictions and forecasts for 2026, 2027, 2030, 2040, and 2050.', 'Alex Macris'],
  ['Gold price forecasts and predictions for 2026-2050', 'Fix_the_words_on_them_to_say_H_Nano_Banana_2_62414_1_fef68dc4f5.webp', 'Learn everything you need to know about gold price forecasts and predictions for 2026, 2027, 2030, 2040, and 2050.', 'Axi Team'],
  ['Habits of Successful Forex Traders', 'enhanced_image_1_17c31b0ac5.webp', 'Discover 20 habits of successful forex traders and incorporate them into your own trading strategy and plan.', 'Milan Cutkovic'],
  ['Silver Price Forecasts', 'Fix_the_words_on_them_to_say_H_Nano_Banana_2_84728_1_ee71ae81c4.webp', 'Learn everything you need to know about silver price forecasts and predictions for 2026, 2027, 2030, 2040, and 2050.', 'Axi Team'],
  ['Perpetual futures contracts (perps): What are they and how to trade them?', 'Fall_B_c883e881e0.webp', 'What are perpetual futures contracts, how do they work, and how to trade them? Learn everything you need to know about perpetual swaps in this guide.', 'Alex Macris'],
  ['Best Prop Firms in 2026: 8 Forex Prop Trading Firms Compared', 'metallic_candlestick_chart_072443d789.webp', 'These are the top 8 proprietary trading firms and forex prop firms, with their advantages and disadvantages, so you can see which one is the best for you.', 'Milan Cutkovic'],
  ['What is proprietary trading and how do prop firms work?', 'strongest_Currencies_in_the_World_471b156161.webp', 'Learn what prop trading is and how prop firms work. Discover how traders make money with funded accounts, business models, and how to get started.', 'Milan Cutkovic'],
  ['What is a funded trading account, how does it work, and how to get one?', 'wallet_withdraw_dashboard_9e0bbb9e1f.webp', 'What is a funded trading account, how does it work, and how to get one? Learn everything you need to know in this comprehensive guide.', 'Alex Macris'],
];

interface HomeViewProps {
  quotes: Record<string, MarketQuote>;
  setView: (view: ViewType) => void;
  openSignUp: () => void;
  signedIn?: boolean;
  navigate?: (path: string) => void;
}

export default function HomeView({ quotes, setView, openSignUp, signedIn = false, navigate: navigateSection }: HomeViewProps) {
  const [selectedInsight, setSelectedInsight] = useState<number | null>(null);
  const reducedMotion = useReducedMotion();
  const { cmsContent } = useSiteCMS();
  const us500Quote = marketQuote(quotes, 'US500');
  const us500Instrument = marketInstrument('US500');
  const navigate = (view: ViewType) => { setView(view); window.scrollTo(0, 0); };
  return (
    <div className="axi-home flex flex-col bg-white">
      <HeroSlideshow signedIn={signedIn} onAction={(action) => {
        if (action === 'open-account') openSignUp();
        else if (action === 'copy') navigate('copy_trading');
        else if (action === 'mcp' && navigateSection) navigateSection('/trading-platforms/mcp');
        else if (action === 'perpetuals') navigate('perpetuals');
        else if (action === 'markets' || action === 'platforms' || action === 'tools') navigate(action);
      }} />
      <MarketRibbon quotes={quotes} onViewMarkets={() => navigate('markets')} />
      <ReferenceHomeSections setView={navigate} openSignUp={openSignUp} signedIn={signedIn} navigate={navigateSection} />
      <section className="reference-band reference-editorial">
        <div className="home-shell">
          <div className="reference-partnership reference-cut">
            <picture><source media="(max-width: 40rem)" srcSet="https://media.axiglobal.net/media/man_city_banner_mobile_f0c6449896.webp" /><img src="https://media.axiglobal.net/media/man_city_banner_desktop_fc2bbd705c.webp" alt="" loading="lazy" onError={event => { event.currentTarget.parentElement?.querySelector('source')?.removeAttribute('srcset'); if (event.currentTarget.getAttribute('src') !== ManCityImage) event.currentTarget.src = ManCityImage; }} /></picture>
            <div><h2 className="home-heading">Passion for the edge, passion for football</h2><p>{cmsContent.home.partnershipSubtitle}</p><button type="button" className="home-button reference-outline" onClick={() => { if (navigateSection) navigateSection('/company/sponsorship'); else { setView('about'); window.scrollTo(0, 0); } }}>Read more <ArrowRight size={17} /></button></div>
          </div>
        </div>
      </section>
      <section className="reference-get-started">
        <div className="home-shell reference-get-started-inner">
          <div className="reference-get-started-copy">
            <p className="home-kicker">///GET STARTED</p>
            <h2 className="home-heading">Get started<br /> with CFD trading.</h2>
            {!signedIn && <button type="button" className="home-button home-button-primary" onClick={openSignUp}>Open account <ArrowRight size={17} /></button>}
            <p>CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage. Please ensure you understand how CFDs work and whether you can afford to take the high risk of losing your money.</p>
          </div>
          <div className="reference-get-started-art">
            <img src={portrait} alt="" loading="lazy" />
            <div className="reference-ticker-card" aria-label="S&amp;P 500 market quote">
              <AssetBrandLogo symbol="US500" size="md" />
              <div className="reference-ticker-id"><strong>US500</strong><span>S&amp;P 500</span></div>
              <span className="reference-ticker-lev">{us500Instrument?.maxLeverage ?? '—'}</span>
              <div className="reference-ticker-price"><b>{formatPrice('US500', us500Quote)}</b><em>{formatChange(us500Quote)}</em></div>
            </div>
          </div>
        </div>
      </section>
      <section className="reference-band reference-editorial">
        <div className="home-shell">
          <p className="home-kicker">///AXI BLOG</p><h2 className="home-heading">Insights to <em>sharpen your edge</em></h2>
          <div className="reference-blog-rail" aria-label="Featured insights" tabIndex={0}>
          {insights.map(([title, image], i) => <button type="button" className="reference-cut" key={title} aria-pressed={selectedInsight === i} onClick={() => setSelectedInsight(i)}><span>{title}</span><img src={`https://media.axiglobal.net/media/${image}`} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} /></button>)}
          </div>
          {selectedInsight !== null && <motion.article key={selectedInsight} className="home-insight-note" initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} aria-live="polite"><h3>{insights[selectedInsight][0]}</h3><p>{insights[selectedInsight][2]}</p><p className="reference-blog-by">by{insights[selectedInsight][3]}</p></motion.article>}
          <button type="button" className="reference-link mt-5" onClick={() => navigate('blog')}>Explore the blog <ArrowRight size={17} aria-hidden="true" /></button>
        </div>
      </section>

    </div>
  );
}
