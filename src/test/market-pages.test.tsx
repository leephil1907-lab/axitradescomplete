import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import App from '../App';
import { MarketCategoryPage, MarketInstrumentPage } from '../components/axi/MarketPages';
import LivePricePage from '../components/axi/sections/LivePricePages';
import { CANONICAL_INSTRUMENTS, DEFAULT_MARKET_QUOTES } from '../data';
import { INSIGHT_POSTS } from '../config/insights';
import {
  marketFromPath, marketCategoryPath, marketInstrumentPath,
  insightFromPath, insightPath,
  isKnownPath,
} from '../config/publicRoutes';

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

/*
 * The generated detail routes: 5 category pages + one page per instrument that
 * has a spec row, and one page per insight. These cover route parsing (a typo
 * must not silently render the homepage), rendering, and the fact that the
 * price shown comes from the quote table rather than hard-coded copy.
 */
describe('market detail route parsing', () => {
  it('parses category and instrument paths', () => {
    expect(marketFromPath('/markets/forex')).toEqual({ category: 'forex', symbol: undefined });
    expect(marketFromPath('/markets/crypto/btcusd')).toEqual({ category: 'crypto', symbol: 'BTCUSD' });
    expect(marketFromPath('/markets/forex/eurusd/')).toEqual({ category: 'forex', symbol: 'EURUSD' });
  });

  it('rejects unknown categories, deeper paths and the terminal itself', () => {
    expect(marketFromPath('/markets')).toBeUndefined();
    expect(marketFromPath('/markets/bonds')).toBeUndefined();
    expect(marketFromPath('/markets/forex/eurusd/extra')).toBeUndefined();
    expect(marketFromPath('/market/forex')).toBeUndefined();
  });

  it('every canonical instrument is a known path', () => {
    let count = 0;
    for (const instrument of CANONICAL_INSTRUMENTS) {
      const slug = instrument.assetClass.toLowerCase() as 'forex' | 'crypto' | 'commodities' | 'indices' | 'shares';
      const path = marketInstrumentPath(slug, instrument.symbol);
      expect(isKnownPath(path), `${path} should be routable`).toBe(true);
      count += 1;
    }
    // Every canonical instrument gets a page — including the spec-only crypto
    // pairs that have no default quote yet.
    expect(count).toBe(CANONICAL_INSTRUMENTS.length);
    expect(count).toBeGreaterThanOrEqual(60);
  });

  it('a spec-only instrument renders its contract details instead of a 404', () => {
    // APTUSD has a canonical spec row but no default quote.
    expect(DEFAULT_MARKET_QUOTES.APTUSD).toBeUndefined();
    render(
      <MarketInstrumentPage
        category="crypto"
        symbol="APTUSD"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={() => {}}
        openSignUp={() => {}}
        signedIn={false}
        navigate={() => {}}
      />
    );
    const body = document.body.textContent ?? '';
    expect(body).toContain('APT/USD');
    expect(body).toContain('Contract size');
    expect(body).toContain('Price unavailable');
    expect(body).not.toContain('Instrument not found');
  });
});

describe('market pages render from live data', () => {
  /*
   * Rendered directly with DEFAULT_MARKET_QUOTES: the App subscribes to the
   * live market feed, which the test environment stubs to zeros, so going
   * through App here would assert against 0.000000 instead of real prices.
   */
  const noop = () => {};

  it('a category page lists its instruments and renders the price', () => {
    const quoteWithRealBook = {
      ...DEFAULT_MARKET_QUOTES,
      EURUSD: { ...DEFAULT_MARKET_QUOTES.EURUSD, bookAvailable: true },
    };
    render(
      <MarketCategoryPage
        category="forex"
        quotes={quoteWithRealBook}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    const table = document.querySelector('.market-table')!;
    expect(table).toBeTruthy();
    expect(table.textContent).toContain('EUR/USD');
    expect(table.textContent).toContain('GBP/USD');
    // The spread comes from the quote table, not a hard-coded string, and is
    // formatted at the instrument's pip precision (EURUSD spread 0.0002 -> 0.0002).
    expect(table.textContent).toContain('0.0002');
    expect(table.textContent).not.toContain('0.0000EUR');
  });

  it('shows real coin artwork and canonical display symbols in crypto market rows', () => {
    render(
      <MarketCategoryPage
        category="crypto"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    const shibRow = document.querySelector('a[href="/markets/crypto/shibusd"]')!;
    const pepeRow = document.querySelector('a[href="/markets/crypto/pepeusd"]')!;
    expect(shibRow.querySelector('.market-row-symbol')?.textContent).toBe('SHIB/USD');
    expect(shibRow.querySelector('img')?.getAttribute('src')).toBe('/crypto-icons/shib.svg');
    expect(pepeRow.querySelector('.market-row-symbol')?.textContent).toBe('PEPE/USD');
    expect(pepeRow.querySelector('img')?.getAttribute('src')).toBe('/crypto-icons/pepe.svg');
  });

  it('shows the coin mark on instrument and live-price pages', () => {
    const { unmount } = render(
      <MarketInstrumentPage
        category="crypto"
        symbol="SHIBUSD"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    expect(document.querySelector('.market-instrument-asset img')?.getAttribute('src')).toBe('/crypto-icons/shib.svg');
    unmount();

    render(
      <LivePricePage
        slug="live-spreads"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    const row = document.querySelector('tr[data-symbol="SHIBUSD"]')!;
    expect(row.textContent).toContain('SHIB/USD');
    expect(row.querySelector('img')?.getAttribute('src')).toBe('/crypto-icons/shib.svg');
  });

  it('an instrument page shows the quote from the table and its contract spec', () => {
    render(
      <MarketInstrumentPage
        category="crypto"
        symbol="BTCUSD"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    const priceEl = document.querySelector('.market-instrument-price')!.textContent ?? '';
    expect(priceEl).toBe('96,450.00');
    const body = document.body.textContent ?? '';
    expect(body).toContain('BTC/USD');
    expect(body).toContain('Contract size');
    expect(body).toContain('Max leverage');
    expect(body).toContain('1:100');
  });

  it('sub-pip instruments keep full precision instead of rounding to zero', () => {
    render(
      <MarketInstrumentPage
        category="crypto"
        symbol="SHIBUSD"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    const priceEl = document.querySelector('.market-instrument-price')!.textContent ?? '';
    expect(priceEl).not.toContain('0.000000');
    expect(priceEl.split('.')[1]?.length ?? 0).toBeGreaterThanOrEqual(6);
  });

  it('keeps sub-pip bid, ask and spread values visible on the instrument page', () => {
    const shibQuote = {
      ...DEFAULT_MARKET_QUOTES.SHIBUSD,
      price: 0.000003157,
      bookAvailable: true,
      bidDiff: -5e-9,
      askDiff: -1e-9,
      spread: 3.999999999999877e-9,
    };
    render(
      <MarketInstrumentPage
        category="crypto"
        symbol="SHIBUSD"
        quotes={{ ...DEFAULT_MARKET_QUOTES, SHIBUSD: shibQuote }}
        setView={noop}
        openSignUp={noop}
        signedIn={false}
        navigate={noop}
      />
    );
    const values = [...document.querySelectorAll('.market-stat-row .market-stat-value')].map(element => element.textContent);
    expect(values[0]).toBe('0.000003152');
    expect(values[1]).toBe('0.000003156');
    expect(values[2]).toBe('0.000000004');
  });

  it('an unknown instrument renders the not-found state rather than a blank page', async () => {
    go('/markets/forex/NOPE');
    render(<App />);
    await waitFor(() => expect(document.body.textContent).toContain('Instrument not found'));
  });

  it('the category table includes spec-only instruments so none are orphaned', () => {
    render(
      <MarketCategoryPage
        category="crypto"
        quotes={DEFAULT_MARKET_QUOTES}
        setView={() => {}}
        openSignUp={() => {}}
        signedIn={false}
        navigate={() => {}}
      />
    );
    const table = document.querySelector('.market-table')!;
    // APTUSD has a spec row but no quote — it must still be listed and linked.
    expect(table.querySelector('a[href="/markets/crypto/aptusd"]')).toBeTruthy();
    // Count matches the canonical crypto list (+ any quote-only symbols).
    const rows = table.querySelectorAll('tbody tr').length;
    expect(rows).toBeGreaterThan(30);
  });

  it('the terminal shows the market directory that links to the generated pages', async () => {
    go('/markets');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.market-directory')).toBeTruthy());
    const directory = document.querySelector('.market-directory')!;
    expect(directory.querySelectorAll('a[data-spa="true"]').length).toBe(5);
  });

  it('clicking a directory tile navigates in-app and updates the URL', async () => {
    go('/markets');
    render(<App />);
    await waitFor(() => expect(document.querySelector('.market-directory')).toBeTruthy());
    const tile = document.querySelector('.market-directory a[href="/markets/crypto"]') as HTMLAnchorElement;
    expect(tile).toBeTruthy();
    fireEvent.click(tile);
    await waitFor(() => expect(window.location.pathname).toBe('/markets/crypto'));
    await waitFor(() => expect(document.querySelector('.market-table')).toBeTruthy());
  });
});

describe('insight article URLs', () => {
  it('parses article and category paths and rejects the index', () => {
    expect(insightFromPath(`/insights/${INSIGHT_POSTS[0].slug}`)).toEqual({ slug: INSIGHT_POSTS[0].slug });
    expect(insightFromPath('/insights/category/forex')).toEqual({ category: 'forex' });
    expect(insightFromPath('/insights')).toBeUndefined();
    expect(insightFromPath('/insights/feed')).toBeUndefined();
  });

  it('every post has a URL and renders its own page', async () => {
    for (const post of INSIGHT_POSTS) {
      const path = insightPath(post.slug);
      expect(isKnownPath(path)).toBe(true);
      go(path);
      const { unmount } = render(<App />);
      await waitFor(() => expect(document.querySelector('.insight-article-title')).toBeTruthy());
      expect(document.querySelector('.insight-article-title')!.textContent).toBe(post.title);
      expect(document.body.textContent).toContain(post.body[0].slice(0, 40));
      unmount();
    }
  });

  it('an unknown slug shows the not-found state', async () => {
    go('/insights/does-not-exist');
    render(<App />);
    await waitFor(() => expect(document.body.textContent).toContain('Article not found'));
  });

  it('the insights index links every post to its own URL', async () => {
    go('/insights');
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('a[data-spa="true"]').length).toBeGreaterThan(0));
    for (const post of INSIGHT_POSTS) {
      expect(document.querySelector(`a[href="${insightPath(post.slug)}"]`), `${post.slug} link missing`).toBeTruthy();
    }
  });
});
