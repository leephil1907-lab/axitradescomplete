import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import App from '../App';
import { DEFAULT_MARKET_QUOTES } from '../data';
import {
  sectionFromPath, allSectionPaths, isSectionPath,
  PLATFORM_PAGES, LIVE_PRICE_PAGES, ACADEMY_PAGES, TOOL_PAGES, COMPANY_PAGES,
  FUNDING_REGION_PAGES, STANDALONE_PAGES, type PlatformSlug,
} from '../config/sectionRoutes';
import { isKnownPath } from '../config/publicRoutes';

const go = (path: string) => window.history.pushState({}, '', path);

let caughtErrors: string[] = [];
beforeEach(() => {
  caughtErrors = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    caughtErrors.push(args.map(a => (a instanceof Error ? a.stack ?? a.message : String(a))).join(' '));
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(caughtErrors, `console.error fired:\n${caughtErrors.join('\n---\n')}`).toEqual([]);
});

describe('section route parsing', () => {
  it('parses every section kind', () => {
    expect(sectionFromPath('/platforms/metatrader-4')).toMatchObject({ kind: 'platform', slug: 'metatrader-4' });
    expect(sectionFromPath('/live-prices/gold')).toMatchObject({ kind: 'live', slug: 'live-gold-prices' });
    expect(sectionFromPath('/academy/glossary')).toMatchObject({ kind: 'academy', slug: 'glossary' });
    expect(sectionFromPath('/tools/simulator')).toMatchObject({ kind: 'tool', slug: 'simulator' });
    expect(sectionFromPath('/company/careers')).toMatchObject({ kind: 'company', slug: 'careers' });
    expect(sectionFromPath('/funds/africa')).toMatchObject({ kind: 'funding', slug: 'africa' });
    expect(sectionFromPath('/demo-account')).toMatchObject({ kind: 'demo' });
    expect(sectionFromPath('/accounts/islamic-account')).toMatchObject({ kind: 'account' });
  });

  it('normalises the Axi-style funding aliases', () => {
    // Axi uses /deposits-and-withdrawals/middle-east-north-africa; our alias
    // maps to the canonical mena slug.
    expect(sectionFromPath('/funds/middle-east-north-africa')).toMatchObject({ kind: 'funding', slug: 'mena' });
    expect(sectionFromPath('/funds/mena')).toMatchObject({ kind: 'funding', slug: 'mena' });
  });

  it('rejects unknown slugs, the bare parent paths and deeper paths', () => {
    expect(sectionFromPath('/platforms')).toBeUndefined();
    expect(sectionFromPath('/platforms/nope')).toBeUndefined();
    expect(sectionFromPath('/academy')).toBeUndefined();
    expect(sectionFromPath('/academy/glossary/x')).toBeUndefined();
    expect(sectionFromPath('/tools')).toBeUndefined();
    expect(sectionFromPath('/company')).toBeUndefined();
    expect(sectionFromPath('/funds')).toBeUndefined();
    expect(sectionFromPath('/funds/atlantis')).toBeUndefined();
  });

  it('every section path is a known path, and the count matches the sitemap source', () => {
    const paths = allSectionPaths();
    expect(paths.length).toBe(
      Object.keys(PLATFORM_PAGES).length + Object.keys(LIVE_PRICE_PAGES).length +
      Object.keys(ACADEMY_PAGES).length + Object.keys(TOOL_PAGES).length +
      Object.keys(COMPANY_PAGES).length + Object.keys(FUNDING_REGION_PAGES).length +
      Object.keys(STANDALONE_PAGES).length
    );
    for (const p of paths) {
      expect(isSectionPath(p), `${p} parser`).toBe(true);
      expect(isKnownPath(p), `${p} known`).toBe(true);
    }
    // 4 platforms + 4 live + 4 academy + 4 tools + 4 company + 6 funding + 5 standalone = 31
    expect(paths.length).toBe(31);
  });
});

describe('every section page renders', () => {
  const CASES: Array<{ path: string; text: string }> = [
    { path: '/platforms/metatrader-4', text: 'MetaTrader 4' },
    { path: '/platforms/metatrader-5', text: 'MetaTrader 5' },
    { path: '/platforms/webtrader', text: 'Axi WebTrader' },
    { path: '/platforms/mobile', text: 'Axi Mobile' },
    { path: '/demo-account', text: 'demo account' },
    { path: '/live-prices/gold', text: 'Live gold prices' },
    { path: '/live-prices/oil', text: 'Live oil prices' },
    { path: '/live-prices/forex', text: 'Live forex prices' },
    { path: '/live-prices/spreads', text: 'Live spreads' },
    { path: '/academy/glossary', text: 'Trading glossary' },
    { path: '/academy/crypto-glossary', text: 'Crypto glossary' },
    { path: '/academy/webinars', text: 'webinars' },
    { path: '/academy/ebooks', text: 'eBooks' },
    { path: '/tools/simulator', text: 'Trading simulator' },
    { path: '/tools/holidays-calendar', text: 'holidays' },
    { path: '/tools/dividend-schedule', text: 'Dividend' },
    { path: '/tools/contract-rollovers', text: 'rollovers' },
    { path: '/company/careers', text: 'Careers' },
    { path: '/company/csr', text: 'social responsibility' },
    { path: '/company/contact', text: 'Contact us' },
    { path: '/company/sponsorship', text: 'Sponsorship' },
    { path: '/trading-platforms/mcp', text: 'Claude' },
    { path: '/trading-platforms/mt4-webtrader', text: 'Choose how to open MT4' },
    { path: '/trading-platforms/mt5-webtrader', text: 'MetaTrader 5' },
    { path: '/about', text: 'From Sydney to an international group' },
    { path: '/legal', text: 'privacy policy' },
    { path: '/accounts/islamic-account', text: 'Islamic' },
    { path: '/funds/africa', text: 'Africa' },
    { path: '/funds/europe', text: 'Europe' },
    { path: '/funds/middle-east-north-africa', text: 'Middle East' },
  ];

  for (const c of CASES) {
    it(`${c.path} renders with its expected content`, async () => {
      go(c.path);
      const { unmount } = render(<App />);
      await waitFor(() => expect(document.body.textContent?.toLowerCase()).toContain(c.text.toLowerCase()));
      if (c.path === '/company/contact') {
        expect(document.body.textContent).toContain('Axi Australia');
        expect(document.body.textContent).toContain('support@axitrades.com');
      }
      if (c.path === '/legal') {
        // Legal documents are served on-page under this site's own domain —
        // never linked out to another company's document bucket.
        expect(document.querySelector('a[href*="axidocs.s3"]')).toBeNull();
        expect(document.body.textContent).toContain('support@axitrades.com');
      }
      // The 404 view must not be what rendered.
      expect(document.body.textContent).not.toContain('Page not found');
      unmount();
    });
  }

  it('the live price page keeps every instrument visible without presenting sample prices as live', async () => {
    go('/live-prices/gold');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.section-table')).toBeTruthy());
    const table = document.querySelector('.section-table')!;
    expect(table.querySelector('[data-symbol="XAUUSD"]')).toBeTruthy();
    expect(table.querySelector('[data-symbol="XAGUSD"]')).toBeTruthy();
    expect(table.textContent).toContain('XAU/USD');
    expect(table.textContent).toContain('XAG/USD');
    expect(table.textContent).toContain('Unavailable');
    expect(table.textContent).not.toContain('2,915.40');
  });

  it('the glossary page lets you search its terms', async () => {
    go('/academy/glossary');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.glossary-search input')).toBeTruthy());
    const input = document.querySelector('.glossary-search input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'leverage' } });
    await waitFor(() => expect(document.querySelectorAll('.glossary-item').length).toBeGreaterThan(0));
    const items = Array.from(document.querySelectorAll('.glossary-item')).map(i => i.textContent).join(' ');
    expect(items.toLowerCase()).toContain('leverage');
  });

  it('the holidays calendar lists a full year of dates', async () => {
    go('/tools/holidays-calendar');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.section-table')).toBeTruthy());
    const rows = document.querySelectorAll('.section-table tbody tr').length;
    expect(rows).toBeGreaterThanOrEqual(10);
  });

  it('the careers page lists real openings', async () => {
    go('/company/careers');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.job-list')).toBeTruthy());
    expect(document.querySelectorAll('.job-row').length).toBeGreaterThanOrEqual(3);
  });

  it('clicking a platform guide tile navigates in-app and updates the URL', async () => {
    go('/platforms');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.section-link-tile[href="/platforms/metatrader-5"]')).toBeTruthy());
    const tile = document.querySelector('.section-link-tile[href="/platforms/metatrader-5"]') as HTMLAnchorElement;
    fireEvent.click(tile);
    await waitFor(() => expect(window.location.pathname).toBe('/platforms/metatrader-5'));
    await waitFor(() => expect(document.body.textContent).toContain('MetaTrader 5'));
  });
});
