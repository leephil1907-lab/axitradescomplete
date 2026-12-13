import type { ViewType } from '../types';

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
  markets: '/markets', platforms: '/platforms', tools: '/tools', about: '/about',
  select: '/select', blog: '/insights', support: '/support', legal: '/legal',
  academy: '/academy', partners: '/partners', promotions: '/promotions',
  forex_vps: '/forex-vps', economic_calendar: '/economic-calendar',
  dashboard: '/dashboard', funds: '/funds', settings: '/settings',
  deposit: '/deposit', quick_deposit: '/quick-deposit', profile: '/profile',
  funding_history: '/funding-history', mt4: '/mt4', mt5: '/mt5', webtrade: '/webtrade',
  copy_trading: '/copy-trading', fees: '/fees', getting_started: '/getting-started',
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
  '/trading': 'webtrade',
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
    || (Object.keys(pageRoutes) as ViewType[]).some(view => pageRoutes[view] === clean);
}
export function pathForView(view: ViewType): string | undefined {
  return isProductView(view) ? productRoutes[view] : pageRoutes[view];
}
