import { useEffect, useMemo, useState } from 'react';
import { Search, TrendingUp, TrendingDown, Star, Radio, ArrowUpRight } from 'lucide-react';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { CanonicalInstrument, MarketQuote } from '../types';
import AssetBrandLogo from './AssetBrandLogo';
import MarketDataAttribution from './MarketDataAttribution';
import { formatChange, formatPrice, hasPrice } from '../lib/quoteDisplay';

const CATEGORIES = [
  { key: 'all', label: 'All markets' },
  { key: 'Forex', label: 'Forex' },
  { key: 'Crypto', label: 'Crypto' },
  { key: 'Indices', label: 'Indices' },
  { key: 'Commodities', label: 'Commodities' },
  { key: 'Shares', label: 'Shares' },
] as const;

type CategoryFilter = typeof CATEGORIES[number]['key'];

function priceDecimals(instrument: CanonicalInstrument): number {
  const pip = Number(instrument.pipSize);
  if (!Number.isFinite(pip) || pip <= 0) return 5;
  const digits = Math.ceil(-Math.log10(pip));
  // FX is usually displayed to a tenth of a pip; other assets use the
  // instrument's configured pip precision, with a readable two-digit floor.
  return Math.min(8, Math.max(2, digits + (instrument.assetClass === 'Forex' ? 1 : 0)));
}

function displayPrice(instrument: CanonicalInstrument, quote?: MarketQuote): string {
  if (!quote || !hasPrice(quote) || !Number(quote.lastUpdated) || quote.status === 'unavailable') return '—';
  const decimals = priceDecimals(instrument);
  return quote.price.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function quoteFreshness(quote?: MarketQuote): { label: string; tone: string } {
  if (!quote || !hasPrice(quote) || !Number(quote.lastUpdated) || quote.status === 'unavailable') {
    return { label: 'Waiting for live quote', tone: 'text-slate-400 bg-slate-100' };
  }
  if (quote.status === 'closed') return { label: 'Market closed · last price', tone: 'text-amber-700 bg-amber-50' };
  if (quote.status === 'delayed') return { label: 'Delayed quote', tone: 'text-amber-700 bg-amber-50' };
  if (quote.status === 'stale' || quote.stale) return { label: 'Stale quote', tone: 'text-amber-700 bg-amber-50' };
  return { label: 'Live reference quote', tone: 'text-emerald-700 bg-emerald-50' };
}

export default function TradingAssets({
  quotes,
  showToast,
  onOpenTerminal,
}: {
  quotes: Record<string, MarketQuote>;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  onOpenTerminal: (symbol: string) => void;
}) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('axi_market_favorites') || 'null');
      return Array.isArray(saved) ? new Set(saved.filter((symbol): symbol is string => typeof symbol === 'string')) : new Set(['EURUSD', 'BTCUSD', 'US500', 'XAUUSD']);
    } catch {
      return new Set(['EURUSD', 'BTCUSD', 'US500', 'XAUUSD']);
    }
  });
  const [showFavorites, setShowFavorites] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  useEffect(() => { setVisibleCount(24); }, [activeCategory, searchQuery, showFavorites]);

  useEffect(() => {
    try { localStorage.setItem('axi_market_favorites', JSON.stringify([...favorites])); } catch { /* storage may be disabled */ }
  }, [favorites]);

  const assets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return CANONICAL_INSTRUMENTS.filter((asset) => {
      const matchesCategory = activeCategory === 'all' || asset.assetClass === activeCategory;
      const matchesSearch = !query || [asset.symbol, asset.displaySymbol, asset.name, asset.exchange]
        .some(value => value.toLowerCase().includes(query));
      return matchesCategory && matchesSearch && (!showFavorites || favorites.has(asset.symbol));
    });
  }, [activeCategory, favorites, searchQuery, showFavorites]);

  const visibleAssets = assets.slice(0, visibleCount);

  const liveCount = CANONICAL_INSTRUMENTS.filter((asset) => {
    const quote = quotes[asset.symbol];
    return Boolean(quote && hasPrice(quote) && quote.lastUpdated && quote.status === 'live' && !quote.stale);
  }).length;

  const toggleFavorite = (symbol: string) => {
    setFavorites(previous => {
      const next = new Set(previous);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return next;
    });
  };

  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-[#ECE9E1] bg-gradient-to-br from-white to-[#FAF6EE] px-5 py-6 text-[#131316] sm:px-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#B51632]">
                <Radio className="h-4 w-4" /> Multi-asset markets
              </div>
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Explore the markets</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Search a curated list of forex, crypto, indices, commodities and share CFDs. Prices come from the configured market feeds; closed or delayed markets are labelled.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:items-end">
              <div className="flex items-center gap-3 rounded-xl border border-[#ECE9E1] bg-white shadow-sm px-4 py-3">
                <span className="relative flex h-2.5 w-2.5">
                  {liveCount > 0 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
                  <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${liveCount > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                </span>
                <div>
                  <div className="text-sm font-black">{liveCount} / {CANONICAL_INSTRUMENTS.length} live</div>
                  <div className="text-[11px] text-slate-500">quotes received · refreshes automatically</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenTerminal('BTCUSD')}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#E4002E] px-4 py-2.5 text-xs font-black text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition hover:bg-[#B51632] focus:outline-none focus:ring-2 focus:ring-[#E4002E]/40"
              >
                Trading terminal <ArrowUpRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          <MarketDataAttribution quotes={quotes} symbols={assets.map(asset => asset.symbol)} />
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label className="relative block min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                placeholder="Search ticker, asset, or exchange…"
                aria-label="Search markets"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm font-medium outline-none transition focus:border-red-500 focus:bg-white focus:ring-4 focus:ring-red-500/10"
              />
            </label>
            <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Market categories">
              {CATEGORIES.map(category => (
                <button
                  key={category.key}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === category.key}
                  onClick={() => setActiveCategory(category.key)}
                  className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-bold transition ${activeCategory === category.key ? 'bg-[#E3000F] text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                  {category.label}
                  <span className="ml-1.5 opacity-70">
                    {category.key === 'all' ? CANONICAL_INSTRUMENTS.length : CANONICAL_INSTRUMENTS.filter(asset => asset.assetClass === category.key).length}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={showFavorites}
              onClick={() => setShowFavorites(value => !value)}
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${showFavorites ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              <Star className={`h-3.5 w-3.5 ${showFavorites ? 'fill-amber-400 text-amber-500' : ''}`} /> Favorites ({favorites.size})
            </button>
          </div>

          <div className="flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900">
            <span className="font-black">ℹ</span>
            <p>Prices are market-feed reference quotes, not guaranteed execution prices. Some exchange data may be delayed or show the last close. The listed CFDs are subject to the platform’s terms and availability.</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="divide-y divide-slate-100 md:hidden">
              {visibleAssets.map(asset => {
                const quote = quotes[asset.symbol];
                const priceAvailable = Boolean(quote && hasPrice(quote) && quote.lastUpdated && quote.status !== 'unavailable');
                const freshness = quoteFreshness(quote);
                const change = priceAvailable ? formatChange(quote) : '—';
                const changePositive = quote?.changeAvailable !== false && quote?.change !== undefined && quote.change >= 0;
                return (
                  <article key={asset.symbol} className="p-3.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        aria-label={`${favorites.has(asset.symbol) ? 'Remove' : 'Add'} ${asset.displaySymbol} ${favorites.has(asset.symbol) ? 'from' : 'to'} favorites`}
                        aria-pressed={favorites.has(asset.symbol)}
                        onClick={() => toggleFavorite(asset.symbol)}
                        className="rounded-md p-1 text-slate-300 transition hover:text-amber-500"
                      >
                        <Star className={`h-4 w-4 ${favorites.has(asset.symbol) ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <AssetBrandLogo symbol={asset.symbol} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-sm font-black text-slate-900">{asset.displaySymbol}</div>
                        <div className="truncate text-xs text-slate-500">{asset.name.replace(/ Share CFD$/, '').replace(/ CFD$/, '')}</div>
                      </div>
                      <div className="text-right">
                        <div className={`font-mono text-sm font-bold ${priceAvailable ? 'text-slate-900' : 'text-slate-400'}`}>{priceAvailable ? displayPrice(asset, quote) : 'Waiting for quote'}</div>
                        <div className={`mt-0.5 text-[11px] font-bold ${!priceAvailable || quote?.changeAvailable === false ? 'text-slate-400' : changePositive ? 'text-emerald-700' : 'text-rose-700'}`}>{change}</div>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 pl-9">
                      <div className="min-w-0">
                        <div className="truncate text-[11px] text-slate-500">{asset.assetClass} · {asset.exchange}</div>
                        {priceAvailable && <div className="mt-0.5 truncate text-[10px] text-slate-400">{quote?.source || 'Market feed'}</div>}
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${freshness.tone}`}>{freshness.label}</span>
                    </div>
                    <div className="mt-3 flex justify-end pl-9">
                      <button type="button" onClick={() => { showToast(`Opening ${asset.displaySymbol} in the trading terminal.`, 'info'); onOpenTerminal(asset.symbol); }} className="inline-flex items-center gap-1 rounded-lg bg-[#E3000F] px-3 py-2 text-xs font-bold text-white transition hover:bg-red-700">
                        Trade <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
              {assets.length === 0 && <div className="px-4 py-10 text-center text-sm text-slate-500">No assets match these filters. Try another ticker or category.</div>}
            </div>
            <div className="hidden md:block md:overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="w-10 px-3 py-3" aria-label="Favorite" />
                    <th className="px-3 py-3">Asset / ticker</th>
                    <th className="px-3 py-3">Category / venue</th>
                    <th className="px-3 py-3 text-right">Reference price</th>
                    <th className="px-3 py-3 text-right">Change</th>
                    <th className="px-3 py-3">Feed status</th>
                    <th className="px-3 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleAssets.map(asset => {
                    const quote = quotes[asset.symbol];
                    const priceAvailable = Boolean(quote && hasPrice(quote) && quote.lastUpdated && quote.status !== 'unavailable');
                    const freshness = quoteFreshness(quote);
                    const change = priceAvailable ? formatChange(quote) : '—';
                    const changePositive = quote?.changeAvailable !== false && quote?.change !== undefined && quote.change >= 0;
                    const updatedAt = priceAvailable ? new Date(Number(quote?.lastUpdated)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                    return (
                      <tr key={asset.symbol} className="group transition hover:bg-slate-50/80">
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            aria-label={`${favorites.has(asset.symbol) ? 'Remove' : 'Add'} ${asset.displaySymbol} ${favorites.has(asset.symbol) ? 'from' : 'to'} favorites`}
                            aria-pressed={favorites.has(asset.symbol)}
                            onClick={() => toggleFavorite(asset.symbol)}
                            className="rounded-md p-1 text-slate-300 transition hover:text-amber-500"
                          >
                            <Star className={`h-4 w-4 ${favorites.has(asset.symbol) ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-3">
                            <AssetBrandLogo symbol={asset.symbol} size="md" />
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-black text-slate-900">{asset.displaySymbol}</div>
                              <div className="max-w-[240px] truncate text-xs text-slate-500">{asset.name.replace(/ Share CFD$/, '').replace(/ CFD$/, '')}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="text-xs font-bold text-slate-700">{asset.assetClass}</div>
                          <div className="text-[11px] text-slate-500">{asset.exchange}</div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className={`font-mono text-sm font-bold ${priceAvailable ? 'text-slate-900' : 'text-slate-300'}`}>
                            {priceAvailable ? displayPrice(asset, quote) : 'Waiting for quote'}
                          </div>
                          {priceAvailable && <div className="mt-0.5 text-[10px] text-slate-400" title={quote?.source || 'Market feed'}>{quote?.source || 'Market feed'}{updatedAt ? ` · ${updatedAt}` : ''}</div>}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className={`inline-flex items-center gap-1 font-mono text-xs font-bold ${!priceAvailable || quote?.changeAvailable === false ? 'text-slate-400' : changePositive ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {priceAvailable && quote?.changeAvailable !== false && (changePositive ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />)}
                            {change}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-bold ${freshness.tone}`}>{freshness.label}</span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              showToast(`Opening ${asset.displaySymbol} in the trading terminal.`, 'info');
                              onOpenTerminal(asset.symbol);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#E3000F] px-3 py-2 text-xs font-bold text-white transition hover:bg-red-700"
                          >
                            Trade <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {assets.length === 0 && (
                    <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">No assets match this search.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-400" style={{ margin: 0 }}>Showing {visibleAssets.length} of {assets.length} matching instruments · Tickers follow the market symbol, not an emoji label.</p>
            {visibleCount < assets.length && (
              <button type="button" onClick={() => setVisibleCount(count => count + 24)} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-900 hover:text-slate-900 cursor-pointer">
                Show more assets
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
