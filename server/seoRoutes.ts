import { CANONICAL_INSTRUMENTS } from '../src/data';
import { INSIGHT_POSTS } from '../src/config/insights';
import { allSectionPaths } from '../src/config/sectionRoutes';
import { MARKET_CATEGORY_SLUGS, marketCategoryPath, marketInstrumentPath, insightPath, type MarketCategorySlug } from '../src/config/publicRoutes';

/**
 * Crawlable indexes.
 *
 * axi.com publishes /robots.txt pointing at a real XML sitemap; this app served
 * neither, so none of its ~130 public URLs were discoverable. The instrument
 * list below is derived from the same tables that render the pages, so the
 * sitemap cannot list a URL that does not exist or miss one that does.
 */
const SITE = 'https://axitrades.com';

const STATIC_PATHS = [
  '/',
  '/markets',
  '/platforms',
  '/accounts',
  '/tools',
  '/about',
  '/select',
  '/insights',
  '/support',
  '/legal',
  '/academy',
  '/partners',
  '/promotions',
  '/forex-vps',
  '/economic-calendar',
  '/copy-trading',
  '/fees',
  '/getting-started',
  '/int/trade/cfds',
  '/int/trade/perpetual-futures',
  '/int/trade/cryptocurrencies/spot',
  '/mt4',
  '/mt5',
  '/webtrade',
];

/** Category of the quote table a canonical instrument belongs to, as a slug. */
function slugFor(assetClass: string): MarketCategorySlug | undefined {
  return (Object.keys(MARKET_CATEGORY_SLUGS) as MarketCategorySlug[]).find(
    slug => MARKET_CATEGORY_SLUGS[slug] === assetClass
  );
}

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildSitemap(): string {
  const urls: { loc: string; priority: string }[] = [];
  for (const p of STATIC_PATHS) urls.push({ loc: `${SITE}${p === '/' ? '' : p}`, priority: p === '/' ? '1.0' : '0.7' });

  for (const slug of Object.keys(MARKET_CATEGORY_SLUGS) as MarketCategorySlug[]) {
    urls.push({ loc: `${SITE}${marketCategoryPath(slug)}`, priority: '0.8' });
  }

  // One page per canonical instrument — including spec-only rows that have no
  // default quote yet (the page renders with its contract spec and a
  // "price unavailable" state). Deduplicated by URL.
  const seen = new Set<string>();
  for (const instrument of CANONICAL_INSTRUMENTS) {
    const slug = slugFor(instrument.assetClass);
    if (!slug) continue;
    const loc = `${SITE}${marketInstrumentPath(slug, instrument.symbol)}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    urls.push({ loc, priority: '0.6' });
  }

  for (const post of INSIGHT_POSTS) {
    urls.push({ loc: `${SITE}${insightPath(post.slug)}`, priority: '0.5' });
  }

  // Section detail pages: platforms, live prices, academy, tools, company,
  // regional funding and the two standalone pages, all derived from the same
  // route table the app uses so the sitemap cannot drift from what resolves.
  for (const path of allSectionPaths()) {
    urls.push({ loc: `${SITE}${path}`, priority: '0.6' });
  }

  const body = urls
    .map(u => `  <url><loc>${escapeXml(u.loc)}</loc><changefreq>daily</changefreq><priority>${u.priority}</priority></url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.w3.org/1999/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function buildRobots(): string {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    '# Private / account-only paths — never index these.',
    'Disallow: /admin',
    'Disallow: /api',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    'Disallow: /dashboard',
    'Disallow: /settings',
    'Disallow: /profile',
    'Disallow: /funds',
    'Disallow: /deposit',
    'Disallow: /quick-deposit',
    'Disallow: /funding-history',
    '',
    `Sitemap: ${SITE}/sitemap.xml`,
    '',
  ].join('\n');
}
