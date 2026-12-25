import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, ArrowUpRight, TrendingUp, TrendingDown, Clock, ShieldCheck, LineChart, Star } from 'lucide-react';
import PageHero from './PageHero';
import MarketDataAttribution from '../MarketDataAttribution';
import { CANONICAL_INSTRUMENTS } from '../../data';
import {
  MARKET_CATEGORY_SLUGS,
  marketCategoryPath,
  marketInstrumentPath,
  type MarketCategorySlug,
} from '../../config/publicRoutes';
import type { MarketQuote } from '../../types';
import { formatQuoteAmount, quoteBook, quoteStatusLabel } from '../../lib/quoteDisplay';
import { normalizeMarketSymbol } from '../../data/marketSymbols';

/*
 * Per-category and per-instrument market pages.
 *
 * Everything rendered here comes from the same canonical instrument table the
 * trading terminal reads, plus its server-backed quote feed. Contract specs
 * (pip size, lot size, min volume, max leverage, exchange) and instrument
 * identity stay together; old sample prices are never used as live quotes.
 */

type Quotes = Record<string, MarketQuote>;

const CATEGORY_COPY: Record<MarketCategorySlug, { label: string; title: string; lede: string; blurb: string }> = {
  forex: {
    label: 'Forex CFDs',
    title: 'Trade forex CFDs',
    lede: 'Currency pairs priced from interbank liquidity, traded as contracts for difference with leverage of up to 1:500.',
    blurb: 'Forex is the deepest market in the world. A forex CFD tracks the exchange rate of one currency against another without you taking delivery of either — you profit or lose on the change in price.',
  },
  crypto: {
    label: 'Crypto CFDs',
    title: 'Trade crypto CFDs',
    lede: 'Bitcoin, Ethereum and 30+ digital assets as CFDs — long or short, 24/7, without owning or storing the underlying coin.',
    blurb: 'A crypto CFD gives you exposure to a coin\u2019s price without a wallet, a private key or custody risk. Positions can be held long or short, and the market never closes.',
  },
  commodities: {
    label: 'Commodities',
    title: 'Trade commodities and metals',
    lede: 'Gold, silver, crude oil and natural gas spot CFDs, priced against the major futures and bullion markets.',
    blurb: 'Commodity CFDs let you trade precious metals and energy without a futures contract or a delivery date. Gold and oil are the most actively traded — and the most sensitive to macro headlines.',
  },
  indices: {
    label: 'Indices',
    title: 'Trade stock indices',
    lede: 'The Dow, S&P 500, Nasdaq 100, FTSE 100 and DAX 40 as single instruments, one price instead of hundreds of shares.',
    blurb: 'An index CFD tracks the value of a whole basket of shares. You get broad market exposure from one position and one margin requirement, instead of buying each constituent stock.',
  },
  shares: {
    label: 'Share CFDs',
    title: 'Trade share CFDs',
    lede: 'CFDs on leading global companies — technology, EVs, streaming, exchanges and more — with leverage and no stamp duty.',
    blurb: 'A share CFD tracks a single company\u2019s share price. You trade the price movement with leverage, and you can go long or short, without owning the underlying stock.',
  },
};

const CATEGORY_ORDER: MarketCategorySlug[] = ['forex', 'crypto', 'commodities', 'indices', 'shares'];

function fmt(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1000) return v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (Math.abs(v) < 0.0001) return v.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
  return v.toPrecision(Math.min(6, Math.max(2, String(Math.round(Math.abs(v))).length + 2)));
}
function priceDigits(v: number): number {
  const a = Math.abs(v);
  if (a >= 1000) return 2;
  if (a >= 1) return 3;
  if (a >= 0.01) return 4;
  return 6;
}

/**
 * Decimals for a quote, taken from the instrument's own pip size rather than
 * guessed from the price magnitude.
 *
 * Guessing broke both ends: EURUSD's 0.0002 spread rounded to "0.000", while
 * SHIB's price came out with six decimals instead of eight. The contract spec
 * already knows the right answer -- a 0.0001 pip means 4 decimal places, a
 * 0.01 pip means 2, an 0.00000001 pip means 8.
 */
function digitsFor(symbol: string, price: number): number {
  const pip = specFor(symbol)?.pipSize;
  if (pip && pip > 0) return Math.min(8, Math.max(2, Math.ceil(-Math.log10(pip))));
  return priceDigits(price);
}
const fmtPrice = (v: number, digits = priceDigits(v)) => formatQuoteAmount(v, digits);

function quotesInCategory(category: MarketCategorySlug, quotes: Quotes): MarketQuote[] {
  const want = MARKET_CATEGORY_SLUGS[category];
  return Object.values(quotes).filter(q => q.category === want);
}

/**
 * Every instrument in a category, including spec-only rows that have no quote
 * yet. A category page that silently omitted them would leave real pages
 * unreachable from the category listing.
 */
interface Row { symbol: string; display: string; name: string; quote?: MarketQuote }
function rowsInCategory(category: MarketCategorySlug, quotes: Quotes): Row[] {
  const want = MARKET_CATEGORY_SLUGS[category];
  const rows: Row[] = [];
  const seen = new Set<string>();
  for (const q of Object.values(quotes)) {
    if (q.category !== want) continue;
    seen.add(q.symbol);
    rows.push({ symbol: q.symbol, display: specFor(q.symbol)?.displaySymbol ?? q.symbol, name: q.name, quote: q });
  }
  for (const inst of CANONICAL_INSTRUMENTS) {
    if (inst.assetClass !== want || seen.has(inst.symbol)) continue;
    seen.add(inst.symbol);
    rows.push({ symbol: inst.symbol, display: inst.displaySymbol, name: inst.name, quote: quotes[inst.symbol] });
  }
  return rows;
}

function specFor(symbol: string) {
  return CANONICAL_INSTRUMENTS.find(i => i.symbol === symbol);
}

/* ------------------------------------------------------------------ *
 * Category page: /markets/<category>
 * ------------------------------------------------------------------ */
export function MarketCategoryPage({
  category,
  quotes,
  setView,
  openSignUp,
  signedIn,
  navigate,
}: {
  category: MarketCategorySlug;
  quotes: Quotes;
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
  navigate: (path: string) => void;
}) {
  const copy = CATEGORY_COPY[category];
  const rows = useMemo(() => rowsInCategory(category, quotes), [category, quotes]);
  const quoted = rows.filter(r => r.quote && Number.isFinite(r.quote.price) && r.quote.price > 0);
  const gainers = quoted.filter(r => (r.quote!.change ?? 0) > 0).length;
  const losers = quoted.filter(r => (r.quote!.change ?? 0) < 0).length;

  return (
    <div className="site-editorial-page market-page">
      <PageHero
        label={copy.label}
        title={copy.title}
        description={copy.lede}
      >
        {!signedIn && (
          <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
            Open an account <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="home-button reference-outline" onClick={() => setView('trading')}>
          Open the terminal
        </button>
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>MARKET SNAPSHOT</p>
        <h2 className="home-heading">{copy.label} at a glance</h2>
        <p className="reference-lede">{copy.blurb}</p>

        <div className="market-stat-row">
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Instruments</span>
            <strong className="market-stat-value">{rows.length}</strong>
          </div>
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Trading higher today</span>
            <strong className="market-stat-value market-stat-up">{gainers}</strong>
          </div>
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Trading lower today</span>
            <strong className="market-stat-value market-stat-down">{losers}</strong>
          </div>
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Max leverage</span>
            <strong className="market-stat-value">
              {specFor(rows[0]?.symbol ?? '')?.maxLeverage ?? '—'}
            </strong>
          </div>
        </div>
      </section>

      <section className="home-shell reference-band market-table-section">
        <p className="home-kicker"><span aria-hidden="true">/// </span>LIVE PRICES</p>
        <h2 className="home-heading">All {copy.label}</h2>
        <div className="market-table-wrap">
          <table className="market-table">
            <thead>
              <tr>
                <th scope="col">Instrument</th>
                <th scope="col">Bid</th>
                <th scope="col">Ask</th>
                <th scope="col">Spread</th>
                <th scope="col">Change</th>
                <th scope="col">Leverage</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ symbol, display, name, quote: q }) => {
                const qq = q ?? quotes[symbol];
                const ok = !!qq && Number.isFinite(qq.price) && qq.price > 0;
                const spec = specFor(symbol);
                const book = ok ? quoteBook(qq) : null;
                const hasBook = typeof book?.spread === 'number' && book.spread > 0;
                const bid = book?.bid ?? 0;
                const ask = book?.ask ?? 0;
                const spread = book?.spread ?? 0;
                const d = digitsFor(symbol, ok ? qq!.price : 1);
                const spreadD = digitsFor(symbol, spread || 1);
                const chg = ok ? qq!.change : 0;
                const hasChange = ok && qq!.changeAvailable !== false;
                return (
                  <tr key={symbol}>
                    <td>
                      <a
                        className="market-row-link"
                        data-spa="true"
                        href={marketInstrumentPath(category, symbol)}
                        onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(marketInstrumentPath(category, symbol)); }}
                      >
                        <span className="market-row-symbol">{display}</span>
                        <span className="market-row-name">{name}</span>
                      </a>
                    </td>
                    <td className="market-cell-num">{hasBook ? fmtPrice(bid, d) : '—'}</td>
                    <td className="market-cell-num">{hasBook ? fmtPrice(ask, d) : '—'}</td>
                    <td className="market-cell-num">{hasBook ? fmtPrice(spread, spreadD) : '—'}</td>
                    <td className={`market-cell-num ${chg >= 0 ? 'market-stat-up' : 'market-stat-down'}`}>
                      {hasChange ? `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%` : '—'}
                    </td>
                    <td className="market-cell-num">{spec?.maxLeverage ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <MarketDataAttribution quotes={quotes} symbols={rows.map(row => row.symbol)} className="mt-3" />
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OTHER MARKETS</p>
        <h2 className="home-heading">Explore other asset classes</h2>
        <div className="market-category-grid">
          {CATEGORY_ORDER.filter(c => c !== category).map(c => (
            <a
              key={c}
              className="market-category-tile reference-cut" data-spa="true"
              href={marketCategoryPath(c)}
              onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(marketCategoryPath(c)); }}
            >
              <span className="market-category-tile-label">{CATEGORY_COPY[c].label}</span>
              <span className="market-category-tile-count">{rowsInCategory(c, quotes).length} instruments</span>
              <ArrowUpRight size={18} aria-hidden="true" className="market-category-tile-arrow" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Instrument page: /markets/<category>/<symbol>
 * ------------------------------------------------------------------ */
export function MarketInstrumentPage({
  category,
  symbol: requestedSymbol,
  quotes,
  setView,
  openSignUp,
  signedIn,
  navigate,
  onTradeSymbol,
}: {
  category: MarketCategorySlug;
  symbol: string;
  quotes: Quotes;
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
  navigate: (path: string) => void;
  onTradeSymbol?: (symbol: string) => void;
}) {
  const symbol = normalizeMarketSymbol(requestedSymbol);
  const known = CANONICAL_INSTRUMENTS.find(i => i.symbol === symbol);
  const live = quotes[symbol];
  const spec = known ?? specFor(symbol);
  const copy = CATEGORY_COPY[category];
  const [isFavorite, setIsFavorite] = useState<boolean>(() => {
    try { return (JSON.parse(window.localStorage.getItem('axi-favorite-symbols') || '[]') as string[]).includes(symbol); } catch { return false; }
  });
  const toggleFavorite = () => {
    setIsFavorite(prev => {
      const next = !prev;
      try {
        const favs = JSON.parse(window.localStorage.getItem('axi-favorite-symbols') || '[]') as string[];
        const updated = next ? Array.from(new Set([...favs, symbol])) : favs.filter(s => s !== symbol);
        window.localStorage.setItem('axi-favorite-symbols', JSON.stringify(updated));
      } catch { /* private mode — favorite just won't persist */ }
      return next;
    });
  };

  // Sibling instruments in the same class, so the page is never a dead end.
  const siblings = useMemo(
    () => Object.values(quotes).filter(q => q.category === MARKET_CATEGORY_SLUGS[category] && q.symbol !== symbol).slice(0, 8),
    [category, quotes, symbol],
  );

  /*
   * Three states, not two:
   *   - no spec at all -> genuinely unknown instrument (a bad URL) -> not found
   *   - spec but no quote -> the instrument is real (17 wider crypto pairs are
   *     spec-only until the live feed supplies them), so show its contract
   *     details with a "price unavailable" placeholder rather than a 404
   *   - spec and quote -> the full page
   */
  if (!spec) {
    return (
      <div className="site-editorial-page market-page">
        <PageHero label={copy.label} title="Instrument not found" description="This instrument is not in the current quote table. Browse the market categories to find what you are looking for." />
        <section className="home-shell reference-band">
          <button type="button" className="home-button home-button-primary" onClick={() => setView('markets')}>View all markets</button>
        </section>
      </div>
    );
  }

  const hasQuote = !!live && Number.isFinite(live.price) && live.price > 0;
  const price = hasQuote ? live.price : 0;
  const d = digitsFor(symbol, price || 1);
  const book = hasQuote ? quoteBook(live) : null;
  const hasBook = typeof book?.spread === 'number' && book.spread > 0;
  const spreadD = digitsFor(symbol, book?.spread || 1);
  const hasChange = hasQuote && live.changeAvailable !== false && Number.isFinite(live.change);
  const bid = book?.bid ?? 0;
  const ask = book?.ask ?? 0;
  const spread = book?.spread ?? 0;
  const up = hasChange ? live.change >= 0 : true;
  const history = hasQuote ? live.history ?? [] : [];
  const minPip = spec.pipSize;
  const pipValuePerLot = minPip * spec.lotSize;
  const quoteAsOf = hasQuote && live.lastUpdated
    ? new Date(live.lastUpdated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : '';


  // Tiny inline sparkline from the quote history we already carry.
  let sparkPath = '';
  if (history.length >= 2) {
    const min = Math.min(...history);
    const max = Math.max(...history);
    const span = max - min || 1;
    sparkPath = history
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${(i / (history.length - 1)) * 100} ${28 - ((v - min) / span) * 26}`)
      .join(' ');
  }

  return (
    <div className="site-editorial-page market-page">
      <PageHero
        label={`${copy.label} / ${spec.displaySymbol}`}
        title={spec.name.toUpperCase().includes('CFD') ? spec.name : spec.name + ' CFD'}
        description={`Market-feed reference quote and contract details for ${spec.name}. Feed source, quote freshness and available bid/ask data are shown below; execution prices may differ.`}
      >
        {!signedIn && (
          <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
            Trade {spec.displaySymbol} <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="home-button reference-outline" onClick={() => { if (onTradeSymbol) onTradeSymbol(symbol); else setView('trading'); }}>
          {onTradeSymbol ? `Trade ${spec.displaySymbol}` : 'Open the terminal'}
        </button>
      </PageHero>

      <section className="home-shell reference-band">
        <div className="market-instrument-head">
          <div>
            <p className="home-kicker"><span aria-hidden="true">/// </span>LIVE PRICE</p>
            <div className="market-instrument-price-row">
              {hasQuote ? (
                <>
                  <span className="market-instrument-price">{fmtPrice(price, d)}</span>
                  {hasChange ? (
                    <span className={`market-instrument-change ${up ? 'market-stat-up' : 'market-stat-down'}`}>
                      {up ? <TrendingUp size={18} aria-hidden="true" /> : <TrendingDown size={18} aria-hidden="true" />}
                      {up ? '+' : ''}{live.change.toFixed(2)}%
                    </span>
                  ) : <span className="market-instrument-change text-slate-400">Change unavailable</span>}
                </>
              ) : (
                <span className="market-instrument-price market-instrument-nodata">Price unavailable</span>
              )}
            </div>
            <p className="market-instrument-sub">
              {hasQuote
                ? `${quoteStatusLabel(live)} · ${live.source || 'Market feed'}${quoteAsOf ? ` · updated ${quoteAsOf}` : ''} · ${spec.currency} · ${spec.exchange}`
                : `Awaiting a verified quote · ${spec.currency} · ${spec.exchange}`}
            </p>
            <MarketDataAttribution quotes={quotes} symbols={[symbol]} className="mt-2" />
            <button
              type="button"
              onClick={toggleFavorite}
              aria-pressed={isFavorite}
              className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-[#E4002E]/40 cursor-pointer sm:min-h-0"
            >
              <Star size={15} aria-hidden="true" className={isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-400'} />
              {isFavorite ? 'In your watchlist' : 'Add to watchlist'}
            </button>
          </div>
          {sparkPath && (
            <svg className="market-sparkline" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
              <path d={`${sparkPath} L 100 30 L 0 30 Z`} fill={up ? 'rgba(18,183,106,0.12)' : 'rgba(227,0,15,0.10)'} stroke="none" />
              <path d={sparkPath} fill="none" stroke={up ? '#0F9D58' : '#E3000F'} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </div>

        <div className="market-stat-row">
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Bid</span>
            <strong className="market-stat-value">{hasBook ? fmtPrice(bid, d) : '—'}</strong>
          </div>
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Ask</span>
            <strong className="market-stat-value">{hasBook ? fmtPrice(ask, d) : '—'}</strong>
          </div>
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Spread</span>
            <strong className="market-stat-value">{hasBook ? fmtPrice(spread, spreadD) : '—'}</strong>
          </div>
          <div className="market-stat reference-cut">
            <span className="market-stat-label">Day change</span>
            <strong className={`market-stat-value ${up ? 'market-stat-up' : 'market-stat-down'}`}>
              {hasChange ? `${up ? '+' : ''}${live.change.toFixed(2)}%` : '—'}
            </strong>
          </div>
          {hasQuote && typeof live.low === 'number' && (
            <div className="market-stat reference-cut">
              <span className="market-stat-label">Low</span>
              <strong className="market-stat-value">{fmtPrice(live.low, d)}</strong>
            </div>
          )}
          {hasQuote && typeof live.high === 'number' && (
            <div className="market-stat reference-cut">
              <span className="market-stat-label">High</span>
              <strong className="market-stat-value">{fmtPrice(live.high, d)}</strong>
            </div>
          )}
        </div>
        {hasQuote && typeof live.high === 'number' && typeof live.low === 'number' && live.high > live.low && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Today's low <strong className="text-slate-700">{fmtPrice(live.low, d)}</strong></span>
              <span className="font-black uppercase tracking-wider text-slate-400">Day range</span>
              <span>Today's high <strong className="text-slate-700">{fmtPrice(live.high, d)}</strong></span>
            </div>
            <div style={{ position: 'relative', height: 6, borderRadius: 999, background: '#ECE9E1', marginTop: 8 }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, Math.max(0, ((price - live.low) / (live.high - live.low)) * 100))}%`, borderRadius: 999, background: '#E4002E' }} />
            </div>
          </div>
        )}
        {sparkPath && (
          <div className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Price history</h3>
              <button type="button" onClick={() => { if (onTradeSymbol) onTradeSymbol(symbol); else setView('trading'); }} className="home-button reference-outline">
                Open full chart <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>
            <svg className="mt-3 h-[180px] w-full" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
              <path d={`${sparkPath} L 100 30 L 0 30 Z`} fill={up ? 'rgba(18,183,106,0.12)' : 'rgba(227,0,15,0.10)'} stroke="none" />
              <path d={sparkPath} fill="none" stroke={up ? '#0F9D58' : '#E3000F'} strokeWidth="1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
              <span>Low {fmtPrice(Math.min(...history), d)}</span>
              <span>Observed feed prices</span>
              <span>High {fmtPrice(Math.max(...history), d)}</span>
            </div>
          </div>
        )}
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>CONTRACT SPECIFICATION</p>
        <h2 className="home-heading">{spec.displaySymbol} contract details</h2>
        <div className="market-spec-grid">
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Symbol</span>
            <strong>{spec.symbol}</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Asset class</span>
            <strong>{spec.assetClass}</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Pip size</span>
            <strong>{spec.pipSize}</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Contract size</span>
            <strong>{spec.lotSize.toLocaleString('en-US')}</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Min. trade size</span>
            <strong>{spec.minVolume} lots</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Max leverage</span>
            <strong>{spec.maxLeverage}</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Trading currency</span>
            <strong>{spec.currency}</strong>
          </div>
          <div className="market-spec-card reference-cut">
            <span className="market-spec-label">Reference venue</span>
            <strong>{spec.exchange}</strong>
          </div>
        </div>
        <p className="market-spec-note">
          <ShieldCheck size={14} aria-hidden="true" /> Value of one pip on one lot: approximately{' '}
          {fmtPrice(pipValuePerLot, 6)} {spec.currency}. Spreads and leverage are indicative and may vary by account type and market conditions.
        </p>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>WHY TRADE {spec.displaySymbol}</p>
        <h2 className="home-heading">Trading {spec.name}</h2>
        <div className="product-info-grid">
          <article className="reference-cut market-info-card">
            <LineChart size={20} aria-hidden="true" />
            <h3>Go long or short</h3>
            <p>Buy a CFD if you expect the price to rise, sell if you expect it to fall. Profits and losses are calculated on the difference between the opening and closing price.</p>
          </article>
          <article className="reference-cut market-info-card">
            <Clock size={20} aria-hidden="true" />
            <h3>Trade on margin</h3>
            <p>Leverage of up to {spec.maxLeverage} means you only post a fraction of the contract value as margin. Leverage magnifies both gains and losses.</p>
          </article>
          <article className="reference-cut market-info-card">
            <ShieldCheck size={20} aria-hidden="true" />
            <h3>Risk controls built in</h3>
            <p>Every position can carry a stop loss and take profit. Pre-trade margin checks run before an order is accepted so you always know the exposure you are opening.</p>
          </article>
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>MORE {copy.label.toUpperCase()}</p>
        <h2 className="home-heading">Other {copy.label}</h2>
        <div className="market-chip-grid">
          <a
            className="market-chip reference-cut" data-spa="true"
            href={marketCategoryPath(category)}
            onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(marketCategoryPath(category)); }}
          >
            All {copy.label} <ArrowUpRight size={14} aria-hidden="true" />
          </a>
          {siblings.map(q => (
            <a
              key={q.symbol}
              className="market-chip reference-cut" data-spa="true"
              href={marketInstrumentPath(category, q.symbol)}
              onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); navigate(marketInstrumentPath(category, q.symbol)); }}
            >
              {q.symbol} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Markets index — the human entry point to the new pages, linked from
 * the /markets terminal so the instrument pages are not orphans.
 * ------------------------------------------------------------------ */
export function MarketDirectory({ quotes, navigate }: { quotes: Quotes; navigate: (path: string) => void }) {
  const total = CANONICAL_INSTRUMENTS.length;
  const quoted = CANONICAL_INSTRUMENTS.filter(instrument => {
    const quote = quotes[instrument.symbol];
    return quote && Number.isFinite(quote.price) && quote.price > 0;
  }).length;

  // Screener-style top movers: biggest absolute % changers from the live feed.
  const slugForAssetClass = (assetClass: string): MarketCategorySlug | undefined =>
    (Object.entries(MARKET_CATEGORY_SLUGS) as Array<[MarketCategorySlug, string]>)
      .find(([, value]) => value === assetClass)?.[0];
  const movers = CANONICAL_INSTRUMENTS
    .map(instrument => ({ instrument, quote: quotes[instrument.symbol] }))
    .filter(({ quote }) => Boolean(quote)
      && Number.isFinite(quote!.price) && quote!.price > 0
      && quote!.changeAvailable !== false
      && Number.isFinite(quote!.change))
    .sort((a, b) => Math.abs(b.quote!.change) - Math.abs(a.quote!.change))
    .slice(0, 6)
    .map(entry => ({ ...entry, slug: slugForAssetClass(entry.instrument.assetClass) }))
    .filter(entry => Boolean(entry.slug));

  const [dirQuery, setDirQuery] = useState('');
  const [dirNoMatch, setDirNoMatch] = useState(false);
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const needle = dirQuery.trim().toUpperCase();
    if (!needle) return;
    const match = CANONICAL_INSTRUMENTS.find(i => i.symbol.toUpperCase().includes(needle) || i.name.toUpperCase().includes(needle));
    const slug = match ? slugForAssetClass(match.assetClass) : undefined;
    if (match && slug) {
      setDirNoMatch(false);
      navigate(marketInstrumentPath(slug, match.symbol));
    } else {
      setDirNoMatch(true);
    }
  };

  return (
    <div className="site-editorial-page market-page">
      <PageHero
        label="GLOBAL MARKETS"
        title="Explore every market."
        description="Browse the full Axi instrument catalogue across forex, crypto, indices, commodities and global shares. Select an instrument to view its market details."
      >
        <span className="market-directory-summary">{total} instruments · {quoted} with current quotes</span>
      </PageHero>

      <form onSubmit={submitSearch} className="home-shell mt-6 flex flex-wrap items-center gap-3" role="search">
        <label className="sr-only" htmlFor="market-quick-search">Quick search for symbol</label>
        <input
          id="market-quick-search"
          value={dirQuery}
          onChange={event => { setDirQuery(event.target.value); setDirNoMatch(false); }}
          placeholder="Quick search for symbol"
          className="min-h-11 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#E4002E]/50 sm:max-w-md"
        />
        <button type="submit" className="min-h-11 rounded-full bg-[#E4002E] px-5 py-2.5 text-[11px] font-black uppercase tracking-wide text-white transition hover:bg-[#B51632] cursor-pointer">
          Search
        </button>
        {dirNoMatch && <span className="text-xs font-semibold text-slate-500">No instrument matches “{dirQuery}”.</span>}
      </form>

      <nav className="market-directory market-category-grid home-shell" aria-label="Market categories">
        {CATEGORY_ORDER.map(category => {
          const path = marketCategoryPath(category);
          return (
            <a
              key={category}
              className="market-category-tile reference-cut"
              data-spa="true"
              href={path}
              onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                navigate(path);
              }}
            >
              <span className="market-category-tile-label">{CATEGORY_COPY[category].label}</span>
              <span className="market-category-tile-count">{rowsInCategory(category, quotes).length} instruments</span>
              <ArrowUpRight className="market-category-tile-arrow" size={16} aria-hidden="true" />
            </a>
          );
        })}
      </nav>
      <div className="home-shell"><MarketDataAttribution quotes={quotes} symbols={CANONICAL_INSTRUMENTS.map(instrument => instrument.symbol)} className="mt-4" /></div>

      {movers.length > 0 && (
        <section className="home-shell market-movers" aria-label="Top movers">
          <div className="market-movers-head">
            <p className="home-kicker"><span aria-hidden="true">/// </span>TOP MOVERS</p>
            <span className="market-movers-note">Biggest movers right now</span>
          </div>
          <div className="market-movers-row">
            {movers.map(({ instrument, quote, slug }) => {
              const q = quote!;
              const path = marketInstrumentPath(slug!, instrument.symbol);
              return (
                <a
                  key={instrument.symbol}
                  className="market-mover-chip"
                  data-spa="true"
                  href={path}
                  onClick={event => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    navigate(path);
                  }}
                >
                  <span className="market-mover-symbol">{instrument.displaySymbol}</span>
                  <span className="market-mover-price">{fmtPrice(q.price, digitsFor(instrument.symbol, q.price))}</span>
                  <span className={q.change < 0 ? 'market-stat-down' : 'market-stat-up'}>
                    {q.change >= 0 ? '+' : ''}{q.change.toFixed(2)}%
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {CATEGORY_ORDER.map(category => {
        const rows = rowsInCategory(category, quotes);
        const categoryName = CATEGORY_COPY[category].label;
        return (
          <section key={category} className="home-shell reference-band market-table-section">
            <div className="market-directory-heading">
              <div>
                <p className="home-kicker"><span aria-hidden="true">/// </span>{categoryName.toUpperCase()}</p>
                <h2 className="home-heading">{categoryName}</h2>
              </div>
              <span className="market-category-tile-count">{rows.length} instruments</span>
            </div>
            <div className="market-table-wrap">
              <table className="market-table">
                <thead>
                  <tr>
                    <th scope="col">Instrument / Ticker</th>
                    <th scope="col">Price</th>
                    <th scope="col">Bid</th>
                    <th scope="col">Ask</th>
                    <th scope="col">Change</th>
                    <th scope="col">Leverage</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ symbol, display, name, quote }) => {
                    const spec = specFor(symbol);
                    const q = quote ?? quotes[symbol];
                    const valid = !!q && Number.isFinite(q.price) && q.price > 0;
                    const book = valid ? quoteBook(q) : null;
                    const hasBook = typeof book?.spread === 'number' && book.spread > 0;
                    const digits = digitsFor(symbol, valid ? q!.price : 1);
                    const bid = book?.bid ?? 0;
                    const ask = book?.ask ?? 0;
                    const hasChange = valid && q!.changeAvailable !== false;
                    return (
                      <tr key={symbol}>
                        <td>
                          <a
                            className="market-row-link"
                            data-spa="true"
                            href={marketInstrumentPath(category, symbol)}
                            onClick={event => {
                              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                              event.preventDefault();
                              navigate(marketInstrumentPath(category, symbol));
                            }}
                          >
                            <span className="market-row-symbol">{display}</span>
                            <span className="market-row-name">{name} · {symbol}</span>
                          </a>
                        </td>
                        <td className="market-cell-num">{valid ? fmtPrice(q!.price, digits) : '—'}</td>
                        <td className="market-cell-num">{hasBook ? fmtPrice(bid, digits) : '—'}</td>
                        <td className="market-cell-num">{hasBook ? fmtPrice(ask, digits) : '—'}</td>
                        <td className={`market-cell-num ${hasChange && q!.change < 0 ? 'market-stat-down' : 'market-stat-up'}`}>
                          {hasChange ? `${q!.change >= 0 ? '+' : ''}${q!.change.toFixed(2)}%` : '—'}
                        </td>
                        <td className="market-cell-num">{spec?.maxLeverage ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
