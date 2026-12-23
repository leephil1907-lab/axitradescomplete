import type { ViewType } from '../types';
import { isSectionPath } from './sectionRoutes';
import { normalizeMarketSymbol } from '../data/marketSymbols';

export const productRoutes = {
  cfds: '/int/trade/cfds',
  perpetuals: '/int/trade/perpetual-futures',
  spot: '/int/trade/cryptocurrencies/spot',
} as const;
export type ProductView = keyof typeof productRoutes;
export const isProductView = (view: ViewType): view is ProductView => Object.prototype.hasOwnProperty.call(productRoutes, view);
export function productFromPath(path: string): ProductView | undefined {
  return (Object.keys(productRoutes) as ProductView[]).find(view => productRoutes[view] === path.replace(/\/$/, ''));
}

const pageRoutes: Partial<Record<ViewType, string>> = {
  home: '/', login: '/login', accounts: '/signup', admin: '/admin',
  markets: '/markets', trading: '/trading', assets: '/market-explorer', platforms: '/platforms', tools: '/tools', about: '/about',
  select: '/select', blog: '/insights', support: '/support', legal: '/legal',
  academy: '/academy', partners: '/partners', promotions: '/promotions',
  forex_vps: '/forex-vps', economic_calendar: '/economic-calendar',
  dashboard: '/dashboard', funds: '/funds', settings: '/settings',
  deposit: '/deposit', quick_deposit: '/quick-deposit', profile: '/profile',
  funding_history: '/funding-history', mt4: '/mt4', mt5: '/mt5', webtrade: '/webtrade',
  copy_trading: '/copy-trading', fees: '/fees', getting_started: '/getting-started', bot: '/trading-bot',
  // Aliases for paths people (and the old marketing links) actually type.
  // These used to fall through to viewFromPath's 'home' default, which served the
  // homepage at eight different URLs with a 200 — a soft 404 that looked like the
  // page had loaded. Each alias now resolves to the page that really covers it.
};

/**
 * Extra paths that resolve to an existing view. Kept separate from pageRoutes so
 * pathForView() keeps returning the canonical URL for each view (no duplicate
 * links in nav or footer).
 */
const aliasRoutes: Record<string, ViewType> = {
  '/register': 'accounts',
  '/signup': 'accounts',
  '/sign-up': 'accounts',
  '/open-account': 'accounts',
  '/terms': 'legal',
  '/privacy': 'legal',
  '/cookies': 'legal',
  '/risk-disclosure': 'legal',
  '/faq': 'support',
  '/help': 'support',
  '/help-centre': 'support',
  '/news': 'blog',
  '/insights/feed': 'blog',
  '/kyc': 'profile',
  '/verify': 'profile',
  '/account': 'dashboard',
  '/wallet': 'funds',
  '/withdraw': 'funds',
  '/platforms/mt4': 'mt4',
  '/platforms/mt5': 'mt5',
};
export function viewFromPath(path: string): ViewType {
  const clean = path.replace(/\/$/, '') || '/';
  return productFromPath(clean)
    ?? aliasRoutes[clean]
    ?? (Object.keys(pageRoutes) as ViewType[]).find(view => pageRoutes[view] === clean)
    ?? 'home';
}

/**
 * True when the URL is not one this application knows. The server uses it to
 * return a real 404 instead of silently serving the homepage under a wrong URL.
 */
export function isKnownPath(path: string): boolean {
  const clean = path.replace(/\/$/, '') || '/';
  return clean === '/'
    || !!productFromPath(clean)
    || !!aliasRoutes[clean]
    || isMarketPath(clean)
    || isInsightPath(clean)
    || isSectionPath(clean)
    || (Object.keys(pageRoutes) as ViewType[]).some(view => pageRoutes[view] === clean);
}
export function pathForView(view: ViewType): string | undefined {
  return isProductView(view) ? productRoutes[view] : pageRoutes[view];
}

/* ------------------------------------------------------------------ *
 * Market detail routes
 *
 * axi.com devotes 523 of its 813 `/int` URLs to `/trade/...` instrument and
 * category pages: `/trade/cfds/forex`, `/trade/cfds/forex/eur-usd`, ... This
 * app ships 113 live quotes but had no URL per instrument, so every quote was
 * only reachable inside a single JS terminal view — nothing was linkable,
 * shareable or indexable. These routes give each asset class and each
 * instrument its own address, derived from the same quote table the terminal
 * reads, so the pages can never drift from the price feed.
 * ------------------------------------------------------------------ */
export const MARKET_CATEGORY_SLUGS = {
  forex: 'Forex',
  crypto: 'Crypto',
  commodities: 'Commodities',
  indices: 'Indices',
  shares: 'Shares',
} as const;
export type MarketCategorySlug = keyof typeof MARKET_CATEGORY_SLUGS;

const MARKET_BASE = '/markets/';
export const marketCategoryPath = (slug: MarketCategorySlug) => `${MARKET_BASE}${slug}`;
export const marketInstrumentPath = (slug: MarketCategorySlug, symbol: string) =>
  `${MARKET_BASE}${slug}/${normalizeMarketSymbol(symbol).toLowerCase()}`;

export interface MarketPath {
  category: MarketCategorySlug;
  symbol?: string;
}
/**
 * Parse `/markets/<category>` and `/markets/<category>/<symbol>`.
 * `/markets` itself stays the terminal view, so a bare `/markets/` prefix that
 * does not name a known category must not be treated as a market page.
 */
export function marketFromPath(path: string): MarketPath | undefined {
  const clean = path.replace(/\/$/, '');
  if (!clean.startsWith(MARKET_BASE)) return undefined;
  const parts = clean.slice(MARKET_BASE.length).split('/').filter(Boolean);
  if (parts.length === 0 || parts.length > 2) return undefined;
  const category = parts[0] as MarketCategorySlug;
  if (!Object.prototype.hasOwnProperty.call(MARKET_CATEGORY_SLUGS, category)) return undefined;
  return { category, symbol: parts[1] ? normalizeMarketSymbol(parts[1]) : undefined };
}
export function isMarketPath(path: string): boolean {
  return !!marketFromPath(path);
}

/* ------------------------------------------------------------------ *
 * Insight article routes — /insights/<slug> and /insights/category/<cat>
 *
 * Articles used to open in a modal with no URL at all, so no post could be
 * shared, linked from a campaign or indexed. axi.com gives every post its own
 * address; this does the same.
 * ------------------------------------------------------------------ */
export interface InsightPath { slug?: string; category?: string }
export function insightFromPath(path: string): InsightPath | undefined {
  const clean = path.replace(/\/$/, '');
  if (clean === '/insights' || clean === '/insights/feed') return undefined; // the index page
  if (!clean.startsWith('/insights/')) return undefined;
  const rest = clean.slice('/insights/'.length).split('/').filter(Boolean);
  if (rest.length === 0 || rest.length > 2) return undefined;
  if (rest[0] === 'category') {
    if (!rest[1]) return undefined;
    return { category: decodeURIComponent(rest[1]) };
  }
  return rest.length === 1 ? { slug: rest[0] } : undefined;
}
export const insightPath = (slug: string) => `/insights/${slug}`;
export const insightCategoryPath = (category: string) =>
  `/insights/category/${encodeURIComponent(category.toLowerCase().replace(/\s+/g, '-'))}`;
export function isInsightPath(path: string): boolean {
  return !!insightFromPath(path);
}
