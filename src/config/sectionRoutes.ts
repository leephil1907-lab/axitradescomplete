/**
 * Section detail routes.
 *
 * axi.com spreads its marketing content across dedicated sub-pages rather than
 * one long page per section: /trading-platforms/metatrader-4, /learn-to-trade/
 * trading-glossary, /trading-tools/trading-simulator, /company/careers,
 * /deposits-and-withdrawals/africa, /trade/live-gold-prices, /demo-account,
 * /trading-accounts/islamic-account.
 *
 * This app previously had a single page per section. These routes give each of
 * those sub-pages a real address, which is what makes them linkable, shareable
 * and indexable. They are plain path tables — no view enum churn — so the
 * router can resolve them with one parser.
 */

export type SectionKind =
  | 'platform'
  | 'demo'
  | 'live'
  | 'academy'
  | 'tool'
  | 'company'
  | 'funding'
  | 'account'
  | 'mcp';

export interface SectionRoute {
  kind: SectionKind;
  slug: string;
  path: string;
}

/* ------------------------------------------------------------------ *
 * Platform sub-pages
 * ------------------------------------------------------------------ */
export const PLATFORM_PAGES = {
  'metatrader-4': {
    path: '/platforms/metatrader-4',
    name: 'MetaTrader 4',
    short: 'MT4',
  },
  'metatrader-5': {
    path: '/platforms/metatrader-5',
    name: 'MetaTrader 5',
    short: 'MT5',
  },
  webtrader: {
    path: '/platforms/webtrader',
    name: 'Axi WebTrader',
    short: 'WebTrader',
  },
  mobile: {
    path: '/platforms/mobile',
    name: 'Axi Mobile Trading',
    short: 'Mobile',
  },
} as const;
export type PlatformSlug = keyof typeof PLATFORM_PAGES;

/* ------------------------------------------------------------------ *
 * Live price pages
 * ------------------------------------------------------------------ */
export const LIVE_PRICE_PAGES = {
  'live-gold-prices': { path: '/live-prices/gold', title: 'Live gold prices', symbols: ['XAUUSD', 'XAGUSD'] },
  'live-oil-prices': { path: '/live-prices/oil', title: 'Live oil prices', symbols: ['USOUSD', 'BRENTUSD', 'NATGAS'] },
  'live-forex-prices': { path: '/live-prices/forex', title: 'Live forex prices', symbols: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY'] },
  'live-spreads': { path: '/live-prices/spreads', title: 'Live spreads', symbols: [] },
} as const;
export type LiveSlug = keyof typeof LIVE_PRICE_PAGES;

/* ------------------------------------------------------------------ *
 * Academy sub-pages
 * ------------------------------------------------------------------ */
export const ACADEMY_PAGES = {
  glossary: { path: '/academy/glossary', title: 'Trading glossary' },
  'crypto-glossary': { path: '/academy/crypto-glossary', title: 'Crypto glossary' },
  webinars: { path: '/academy/webinars', title: 'Webinars' },
  ebooks: { path: '/academy/ebooks', title: 'eBooks' },
} as const;
export type AcademySlug = keyof typeof ACADEMY_PAGES;

/* ------------------------------------------------------------------ *
 * Tools sub-pages
 * ------------------------------------------------------------------ */
export const TOOL_PAGES = {
  simulator: { path: '/tools/simulator', title: 'Trading simulator' },
  'holidays-calendar': { path: '/tools/holidays-calendar', title: 'Holidays calendar' },
  'dividend-schedule': { path: '/tools/dividend-schedule', title: 'Dividend forecast schedule' },
  'contract-rollovers': { path: '/tools/contract-rollovers', title: 'Contract rollovers' },
} as const;
export type ToolSlug = keyof typeof TOOL_PAGES;

/* ------------------------------------------------------------------ *
 * Company sub-pages
 * ------------------------------------------------------------------ */
export const COMPANY_PAGES = {
  careers: { path: '/company/careers', title: 'Careers' },
  csr: { path: '/company/csr', title: 'Corporate social responsibility' },
  contact: { path: '/company/contact', title: 'Contact us' },
  sponsorship: { path: '/company/sponsorship', title: 'Sponsorship' },
} as const;
export type CompanySlug = keyof typeof COMPANY_PAGES;

/* ------------------------------------------------------------------ *
 * Regional funding pages
 * ------------------------------------------------------------------ */
export const FUNDING_REGION_PAGES = {
  africa: { path: '/funds/africa', title: 'Africa' },
  asia: { path: '/funds/asia', title: 'Asia' },
  europe: { path: '/funds/europe', title: 'Europe' },
  'latin-america': { path: '/funds/latin-america', title: 'Latin America' },
  mena: { path: '/funds/middle-east-north-africa', title: 'Middle East & North Africa' },
  'north-america': { path: '/funds/north-america', title: 'North America' },
} as const;
export type FundingRegionSlug = keyof typeof FUNDING_REGION_PAGES;

/* ------------------------------------------------------------------ *
 * Standalone pages
 * ------------------------------------------------------------------ */
export const STANDALONE_PAGES = {
  demo: { path: '/demo-account', kind: 'demo' as const },
  islamic: { path: '/accounts/islamic-account', kind: 'account' as const },
  mcp: { path: '/trading-platforms/mcp', kind: 'mcp' as const },
  // Official Axi browser-terminal URLs (axi.com/int/trading-platforms/
  // mt4-webtrader + mt5-webtrader): these open the live MT sessions directly.
  'mt4-webtrader': { path: '/trading-platforms/mt4-webtrader', kind: 'platform' as const },
  'mt5-webtrader': { path: '/trading-platforms/mt5-webtrader', kind: 'platform' as const },
} as const;

/* ------------------------------------------------------------------ *
 * Parser
 * ------------------------------------------------------------------ */
/*
 * Route lookup is by full path, not by slug, because the URL segment and the
 * table key are not always the same string: LIVE_PRICE_PAGES is keyed
 * 'live-gold-prices' (the Axi URL's name) while the path is /live-prices/gold.
 */
const PATH_LOOKUP: Record<string, SectionRoute> = (() => {
  const map: Record<string, SectionRoute> = {};
  const add = (kind: SectionKind, slug: string, path: string) => {
    map[path] = { kind, slug, path };
  };
  for (const [slug, p] of Object.entries(PLATFORM_PAGES)) add('platform', slug, p.path);
  for (const [slug, p] of Object.entries(LIVE_PRICE_PAGES)) add('live', slug, p.path);
  for (const [slug, p] of Object.entries(ACADEMY_PAGES)) add('academy', slug, p.path);
  for (const [slug, p] of Object.entries(TOOL_PAGES)) add('tool', slug, p.path);
  for (const [slug, p] of Object.entries(COMPANY_PAGES)) add('company', slug, p.path);
  for (const [slug, p] of Object.entries(FUNDING_REGION_PAGES)) add('funding', slug, p.path);

  // Axi-style aliases: /deposits-and-withdrawals/<region> and the short names
  // for the MENA and Latin America pages.
  add('funding', 'mena', '/funds/middle-east-north-africa');
  add('funding', 'mena', '/deposits-and-withdrawals/middle-east-north-africa');
  add('funding', 'mena', '/funds/mena');
  add('funding', 'latin-america', '/deposits-and-withdrawals/latin-america');
  add('funding', 'africa', '/deposits-and-withdrawals/africa');
  add('funding', 'asia', '/deposits-and-withdrawals/asia');
  add('funding', 'europe', '/deposits-and-withdrawals/europe');
  add('funding', 'north-america', '/deposits-and-withdrawals/north-america');

  return map;
})();

const aliases: Record<string, SectionRoute> = {
  '/live-gold-prices': { kind: 'live', slug: 'live-gold-prices', path: '/live-prices/gold' },
  '/live-oil-prices': { kind: 'live', slug: 'live-oil-prices', path: '/live-prices/oil' },
  '/live-forex-prices': { kind: 'live', slug: 'live-forex-prices', path: '/live-prices/forex' },
  '/live-spreads': { kind: 'live', slug: 'live-spreads', path: '/live-prices/spreads' },
  '/trading-platforms/metatrader-4': { kind: 'platform', slug: 'metatrader-4', path: '/platforms/metatrader-4' },
  '/trading-platforms/metatrader-5': { kind: 'platform', slug: 'metatrader-5', path: '/platforms/metatrader-5' },
  '/trading-platforms/axi-trading-platform': { kind: 'platform', slug: 'webtrader', path: '/platforms/webtrader' },
  '/trading-tools/trading-simulator': { kind: 'tool', slug: 'simulator', path: '/tools/simulator' },
  '/trading-tools/holidays-calendar': { kind: 'tool', slug: 'holidays-calendar', path: '/tools/holidays-calendar' },
  '/trading-tools/dividend-forecast-schedule': { kind: 'tool', slug: 'dividend-schedule', path: '/tools/dividend-schedule' },
  '/trading-tools/futures-cfd-contract-rollovers': { kind: 'tool', slug: 'contract-rollovers', path: '/tools/contract-rollovers' },
  '/learn-to-trade/trading-glossary': { kind: 'academy', slug: 'glossary', path: '/academy/glossary' },
  '/learn-to-trade/crypto-glossary': { kind: 'academy', slug: 'crypto-glossary', path: '/academy/crypto-glossary' },
  '/learn-to-trade/webinars': { kind: 'academy', slug: 'webinars', path: '/academy/webinars' },
  '/learn-to-trade/ebooks': { kind: 'academy', slug: 'ebooks', path: '/academy/ebooks' },
};

export function sectionFromPath(path: string): SectionRoute | undefined {
  const clean = path.replace(/\/$/, '') || '/';

  for (const [slug, page] of Object.entries(STANDALONE_PAGES)) {
    if (page.path === clean) return { kind: page.kind, slug, path: page.path };
  }

  const direct = PATH_LOOKUP[clean];
  if (direct) return { kind: direct.kind, slug: direct.slug, path: clean };

  const alias = aliases[clean];
  if (alias) return alias;

  return undefined;
}

export function isSectionPath(path: string): boolean {
  return !!sectionFromPath(path);
}

/** Every canonical section path, for the sitemap. Aliases are not included. */
export function allSectionPaths(): string[] {
  return [
    ...Object.values(PLATFORM_PAGES).map(p => p.path),
    ...Object.values(LIVE_PRICE_PAGES).map(p => p.path),
    ...Object.values(ACADEMY_PAGES).map(p => p.path),
    ...Object.values(TOOL_PAGES).map(p => p.path),
    ...Object.values(COMPANY_PAGES).map(p => p.path),
    ...Object.values(FUNDING_REGION_PAGES).map(p => p.path),
    ...Object.values(STANDALONE_PAGES).map(p => p.path),
  ];
}
