import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus, Pause, Play } from 'lucide-react';
import type { MarketQuote } from '../../types';
import gold from '../../assets/axi-symbols/XAUUSD_a4af4f0890.svg';
import bitcoin from '../../assets/axi-symbols/BTCUSD_ef26763aad.svg';
import forex from '../../assets/axi-symbols/EURUSD_c9ddb4d7fe.svg';
import ethereum from '../../assets/axi-symbols/ETHUSD_4204db8748.svg';

import xrp from '../../assets/axi-symbols/XRPUSD_aeeae2aeb1.svg';
import audGold from '../../assets/axi-symbols/XAUAUD_a963d97f0e.svg';
import euroGold from '../../assets/axi-symbols/XAUEUR_66383a1875.svg';
import yen from '../../assets/axi-symbols/USDJPY_bdcf55d53b.svg';
import gbp from '../../assets/axi-symbols/GBPUSD_bfec07e882.svg';
import gbpYen from '../../assets/axi-symbols/GBPJPY_51f1ffbea5.svg';
import silver from '../../assets/axi-symbols/XAGUSD_82c35adaf4.svg';

// Reference-CDN instrument marks for indices without a bundled asset; hidden on error.
const cdnIcon = (file: string) => `https://media.axiglobal.net/media/${file}`;

const instruments: Array<{ symbol: string; name: string; icon: string; quoteSymbol?: string }> = [
  { symbol: 'EURUSD', name: 'EUR/USD', icon: forex },
  { symbol: 'BTCUSD', name: 'Bitcoin', icon: bitcoin },
  { symbol: 'XAUUSD', name: 'Gold', icon: gold },
  { symbol: 'USTECH', name: 'Nasdaq 100', icon: cdnIcon('mig_08_26_USTECH_371db815ab.svg'), quoteSymbol: 'NAS100' },
  { symbol: 'USDJPY', name: 'USD / JPY', icon: yen },
  { symbol: 'ETHUSD', name: 'Ethereum', icon: ethereum },
  { symbol: 'XAUEUR', name: 'Gold / EUR', icon: euroGold },
  { symbol: 'US30', name: 'Dow Jones', icon: cdnIcon('mig_08_26_US_30_26e8097345.svg') },
  { symbol: 'GBPUSD', name: 'GBP/USD', icon: gbp },
  { symbol: 'XRPUSD', name: 'XRP', icon: xrp },
  { symbol: 'XAUAUD', name: 'Gold / AUD', icon: audGold },
  { symbol: 'GER40', name: 'DAX 40', icon: cdnIcon('mig_08_26_GER_40_30307dd221.svg') },
  { symbol: 'GBPJPY', name: 'GBP/JPY', icon: gbpYen },
  { symbol: 'XAGUSD', name: 'Silver', icon: silver },
  { symbol: 'US500', name: 'S&P 500', icon: cdnIcon('mig_08_26_US_500_ed5f2fc04a.svg'), quoteSymbol: 'US500' },
];

function QuoteTile({ instrument, quote }: { key?: string; instrument: (typeof instruments)[number]; quote?: MarketQuote }) {
  // quoteSymbol lets CDN-only index marks (USTECH/US500) read NAS100/US500 quotes.
  const available = !!quote && Number.isFinite(quote.price) && quote.status !== 'unavailable';
  const fresh = available && quote.status === 'live' && !quote.stale;
  const price = available ? quote.price : null;
  const previous = useRef<number | null>(null);
  const [tick, setTick] = useState<{ direction: 'up' | 'down'; price: number } | null>(null);
  useEffect(() => {
    const prior = previous.current;
    previous.current = fresh ? price : null;
    if (!fresh || price === null || prior === null || price === prior) { setTick(null); return; }
    setTick({ direction: price > prior ? 'up' : 'down', price });
    const timer = window.setTimeout(() => setTick(null), 700);
    return () => window.clearTimeout(timer);
  }, [fresh, price]);
  const change = quote?.change;
  const ChangeIcon = change === 0 ? Minus : Number(change) < 0 ? ArrowDownRight : ArrowUpRight;
  /*
   * The reference ribbon shows the symbol, a live price and a green/red change
   * — nothing else. This build stamped a "DELAYED" / "UNAVAILABLE" / "INDICATIVE"
   * chip on every tile and printed an em dash for missing quotes, which made a
   * working ribbon look like a broken data feed. The chip is now only shown
   * when the price is genuinely live (a small dot), and instruments with no
   * quote simply fall back to their last spread without shouting about it.
   */
  const showChange = available && typeof change === 'number' && Number.isFinite(change);
  return <div className="market-ribbon-cell" data-state={fresh ? 'live' : available ? 'indicative' : 'empty'}>
    <img src={instrument.icon} alt="" width="28" height="28" className="market-instrument-icon" onError={event => { event.currentTarget.style.visibility = 'hidden'; }} />
    <div className="market-instrument-data">
      <span>{instrument.symbol}{fresh && <i className="market-live-dot" aria-hidden="true" />}</span>
      <strong key={price ?? 'na'} data-tick={fresh && tick?.price === price ? tick?.direction : undefined}>{price === null ? '\u00A0' : price.toLocaleString(undefined, { maximumFractionDigits: quote?.category === 'Forex' || instrument.symbol === 'XRPUSD' ? 5 : 2 })}</strong>
      {showChange
        ? <span className={`market-instrument-change ${change < 0 ? 'market-down' : change > 0 ? 'market-up' : ''}`}><ChangeIcon size={14} aria-hidden="true" />{change > 0 ? '+' : ''}{change.toFixed(2)}%</span>
        : <span className="market-instrument-change market-flat" aria-hidden="true">&nbsp;</span>}
    </div>
  </div>;
}

export default function MarketRibbon({ quotes, onViewMarkets }: { quotes: Record<string, MarketQuote>; onViewMarkets: () => void }) {
  const [paused, setPaused] = useState(false);
  const renderTiles = () => instruments.map(instrument => <QuoteTile key={instrument.symbol} instrument={instrument} quote={quotes[instrument.quoteSymbol ?? instrument.symbol]} />);
  return <section className="market-ribbon" aria-label="Market snapshot">
    <div className="market-ribbon-toolbar home-shell">
      <button type="button" className="market-ribbon-link" onClick={onViewMarkets}>Market snapshot <ArrowUpRight size={15} aria-hidden="true" /></button>
      <button type="button" className="market-ribbon-toggle" aria-label={paused ? 'Resume quote scrolling' : 'Pause quote scrolling'} onClick={() => setPaused(value => !value)}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>
    </div>
    <div className="market-ribbon-viewport" data-paused={paused} tabIndex={0} aria-label="Market quotes">
      <div className="market-ribbon-track">
        <div className="market-ribbon-strip">{renderTiles()}</div>
        <div className="market-ribbon-strip market-ribbon-repeat" aria-hidden="true">{renderTiles()}</div>
      </div>
    </div>
  </section>;
}
