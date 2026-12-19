import { ArrowRight, ArrowUpRight, TrendingUp, TrendingDown } from 'lucide-react';
import PageHero from '../PageHero';
import MarketDataAttribution from '../../MarketDataAttribution';
import AssetBrandLogo from '../../AssetBrandLogo';
import { CANONICAL_INSTRUMENTS } from '../../../data';
import { marketInstrument, marketQuote } from '../../../lib/market';
import { LIVE_PRICE_PAGES, type LiveSlug } from '../../../config/sectionRoutes';
import { marketInstrumentPath } from '../../../config/publicRoutes';
import type { MarketQuote } from '../../../types';
import { formatQuoteAmount, quoteBook } from '../../../lib/quoteDisplay';

/*
 * Live price pages: /live-prices/gold, /live-prices/oil, /live-prices/forex,
 * /live-prices/spreads.
 *
 * axi.com maintains four equivalent pages (/trade/live-gold-prices,
 * live-oil-prices, live-forex-prices, live-spreads) that capture "live gold
 * price" style searches. This renders the same data the terminal shows, from
 * the same quote feed — no separate snapshot, so the numbers cannot drift.
 */

type Quotes = Record<string, MarketQuote>;

const LIVE_SYMBOLS: Record<LiveSlug, string[]> = {
  'live-gold-prices': ['XAUUSD', 'XAGUSD'],
  'live-oil-prices': ['USOUSD', 'BRENTUSD', 'NATGAS'],
  'live-forex-prices': ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY'],
  'live-spreads': CANONICAL_INSTRUMENTS.map(instrument => instrument.symbol),
};

const LIVE_CATEGORY: Record<LiveSlug, 'commodities' | 'forex' | 'mixed'> = {
  'live-gold-prices': 'commodities',
  'live-oil-prices': 'commodities',
  'live-forex-prices': 'forex',
  'live-spreads': 'mixed',
};

function digitsFor(sym: string, price: number): number {
  const a = Math.abs(price);
  if (sym === 'XAUUSD' || sym === 'XAGUSD' || sym === 'USOUSD' || sym === 'BRENTUSD') {
    // metals and oils quote to 2-3 decimals in their own units
    return sym === 'XAGUSD' ? 3 : 2;
  }
  if (sym === 'NATGAS') return 3;
  if (a >= 1000) return 2;
  if (a >= 1) return 4;
  return 5;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmt = (v: number, d: number) => formatQuoteAmount(v, d);

export default function LivePricePage({
  slug,
  quotes,
  navigate,
  setView,
  openSignUp,
  signedIn,
}: {
  slug: LiveSlug;
  quotes: Quotes;
  navigate: (path: string) => void;
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
}) {
  const page = LIVE_PRICE_PAGES[slug];
  const symbols = LIVE_SYMBOLS[slug];
  const isSpreads = slug === 'live-spreads';
  const category = LIVE_CATEGORY[slug];
  const others = (Object.keys(LIVE_PRICE_PAGES) as LiveSlug[]).filter(s => s !== slug);

  const rows = symbols.flatMap(sym => {
    const spec = marketInstrument(sym);
    if (!spec) return [];
    const q = marketQuote(quotes, sym) || {
      symbol: sym, name: spec.name, category: spec.assetClass,
      price: 0, change: 0, changeAvailable: false, bookAvailable: false,
    } as MarketQuote;
    return [{ sym, spec, q }];
  });

  const go = (path: string) => (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(path);
  };

  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label={`Live prices / ${page.title.replace('Live ', '')}`}
        title={page.title}
        description={isSpreads
          ? 'Indicative spreads on every instrument on the platform, updated continuously from the live feed.'
          : `Indicative price, bid, ask and spread for ${page.title.replace('Live ', '')}, updated continuously from the live feed.`}
      >
        <button type="button" className="home-button home-button-primary" onClick={() => setView('trading')}>
          Open the terminal <ArrowRight size={17} aria-hidden="true" />
        </button>
        {!signedIn && (
          <button type="button" className="home-button reference-outline" onClick={openSignUp}>
            Open an account
          </button>
        )}
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>{isSpreads ? 'LIVE SPREADS' : 'LIVE PRICES'}</p>
        <h2 className="home-heading">
          {isSpreads
            ? 'Spreads on every instrument'
            : `${cap(page.title.replace('Live ', '').split(' prices')[0])} prices right now`}
        </h2>

        {!isSpreads && (
          <div className="live-tiles">
            {rows.filter(({ q }) => q.price > 0).slice(0, 4).map(({ sym, q }) => {
              const d = digitsFor(sym, q.price);
              const hasChange = q.changeAvailable !== false && Number.isFinite(q.change);
              const up = hasChange && q.change >= 0;
              const spec = marketInstrument(sym);
              return (
                <div key={sym} className="live-tile reference-cut">
                  <div className="live-tile-top">
                    <span className="live-tile-symbol">{spec?.displaySymbol ?? sym}</span>
                    <span className={`live-tile-change ${hasChange && up ? 'market-stat-up' : 'market-stat-down'}`}>
                      {hasChange
                        ? <>{up ? <TrendingUp size={13} aria-hidden="true" /> : <TrendingDown size={13} aria-hidden="true" />} {up ? '+' : ''}{q.change.toFixed(2)}%</>
                        : '—'}
                    </span>
                  </div>
                  <div className="live-tile-price">{fmt(q.price, d)}</div>
                  <div className="live-tile-sub">{spec?.name ?? sym} · {spec?.currency ?? 'USD'}</div>
                </div>
              );
            })}
          </div>
        )}

        <div className="section-table-wrap reference-cut market-table-gap">
          <table className="section-table">
            <thead>
              <tr>
                <th scope="col">Instrument</th>
                <th scope="col" className="st-right">Last</th>
                <th scope="col" className="st-right">Bid</th>
                <th scope="col" className="st-right">Ask</th>
                <th scope="col" className="st-right">Spread</th>
                <th scope="col" className="st-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ sym, q }) => {
                const hasPrice = Number.isFinite(q.price) && q.price > 0;
                const d = digitsFor(sym, hasPrice ? q.price : 1);
                const book = hasPrice ? quoteBook(q) : null;
                const hasBook = typeof book?.spread === 'number' && book.spread > 0;
                const hasChange = hasPrice && q.changeAvailable !== false;
                const bid = book?.bid ?? null;
                const ask = book?.ask ?? null;
                const spread = book?.spread ?? null;
                const spec = marketInstrument(sym);
                const up = q.change >= 0;
                return (
                  <tr key={sym} data-symbol={sym}>
                    <td>
                      <a
                        className="market-row-link"
                        data-spa="true"
                        href={marketInstrumentPath(category === 'mixed' ? (spec.assetClass.toLowerCase() as 'forex' | 'crypto' | 'commodities' | 'indices' | 'shares') : category, sym)}
                        onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(marketInstrumentPath(category === 'mixed' ? (spec.assetClass.toLowerCase() as 'forex' | 'crypto' | 'commodities' | 'indices' | 'shares') : category, sym)); }}
                      >
                        <div className="market-row-identity">
                          {spec?.assetClass === 'Crypto' && <AssetBrandLogo symbol={sym} size="sm" />}
                          <div className="market-row-copy">
                            <span className="market-row-symbol">{spec?.displaySymbol ?? sym}</span>
                            <span className="market-row-name">{spec?.name ?? sym}</span>
                          </div>
                        </div>
                      </a>
                    </td>
                    <td className="st-right st-mono">{hasPrice ? fmt(q.price, d) : 'Unavailable'}</td>
                    <td className="st-right st-mono">{bid === null ? '—' : fmt(bid, d)}</td>
                    <td className="st-right st-mono">{ask === null ? '—' : fmt(ask, d)}</td>
                    <td className="st-right st-mono">{hasBook && spread !== null ? fmt(spread, d >= 4 ? d : 2) : '—'}</td>
                    <td className={`st-right st-mono ${hasChange && up ? 'market-stat-up' : 'market-stat-down'}`}>
                      {hasChange ? `${up ? '+' : ''}${q.change.toFixed(2)}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="section-note">
          Prices are indicative reference prices from the live feed and are not executable quotes, so they may differ slightly from the price your order fills at. Spreads widen around major news and at the daily rollover.
        </p>
        <MarketDataAttribution quotes={quotes} symbols={symbols} className="mt-2" />
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OTHER LIVE PAGES</p>
        <h2 className="home-heading">More live price pages</h2>
        <div className="section-link-grid">
          {others.map(s => (
            <a
              key={s}
              className="section-link-tile reference-cut"
              data-spa="true"
              href={LIVE_PRICE_PAGES[s].path}
              onClick={go(LIVE_PRICE_PAGES[s].path)}
            >
              <span className="section-link-tile-title">{LIVE_PRICE_PAGES[s].title}</span>
              <span className="section-link-tile-sub">Live feed</span>
              <ArrowUpRight size={18} aria-hidden="true" className="section-link-tile-arrow" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
