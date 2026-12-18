import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import App from '../App';
import Header from '../components/Header';
import { COUNTRIES } from '../data';
import { pathForView } from '../config/publicRoutes';
import type { ViewType } from '../types';

const go = (path: string) => window.history.pushState({}, '', path);

// ---------------------------------------------------------------------------
// Every console.error during the suite is a defect (React warnings, crashed
// render paths, missing keys, ...). Fail the suite if any fire.
// ---------------------------------------------------------------------------
const ALLOWED_CONSOLE_ERRORS: string[] = [];
let caughtErrors: string[] = [];

beforeEach(() => {
  caughtErrors = [];
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
    caughtErrors.push(
      args.map(arg => (arg instanceof Error ? arg.stack ?? arg.message : String(arg))).join(' ')
    );
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  const unexpected = caughtErrors.filter(
    message => !ALLOWED_CONSOLE_ERRORS.some(pattern => message.includes(pattern))
  );
  expect(unexpected, `console.error fired during test:\n${unexpected.join('\n---\n')}`).toEqual([]);
});

const main = () => document.querySelector('main');
const mainText = () => main()?.textContent ?? '';

describe('every routable page renders cleanly', () => {
  const ROUTABLE: ViewType[] = [
    'home', 'login', 'accounts', 'markets', 'trading', 'assets', 'platforms', 'tools', 'about', 'select',
    'blog', 'support', 'legal', 'academy', 'partners', 'promotions', 'forex_vps',
    'economic_calendar', 'dashboard', 'funds', 'settings', 'admin', 'deposit',
    'quick_deposit', 'profile', 'funding_history', 'mt4', 'mt5', 'webtrade',
    'cfds', 'perpetuals', 'spot', 'copy_trading', 'fees', 'getting_started',
  ];

  for (const view of ROUTABLE) {
    it(`renders ${view}`, async () => {
      go(pathForView(view) ?? '/');
      const { unmount } = render(<App />);
      await waitFor(() =>
        expect(mainText().length, `view "${view}" rendered an empty main`).toBeGreaterThan(40)
      );
      unmount();
    });
  }
});

describe('navigation (desktop + URL integrity)', () => {
  // Nine animated transitions and deliberate settle waits can exceed Vitest's
  // default five-second test timeout on a loaded CI runner.
  it('every header nav group opens and its primary child navigates', async () => {
    go('/');
    render(<App />);
    const nav = document.querySelector('nav[aria-label="Primary"]')!;
    const cases: Array<[string, string, string]> = [
      ['Markets', 'Market explorer', '/market-explorer'],
      ['Markets', 'Trading terminal', '/trading'],
      ['Platforms', 'Platform overview', '/platforms'],
      ['Accounts', 'Account types', '/signup'],
      ['Funds', 'Funding overview', '/funds'],
      ['Tools', 'Trading tools', '/tools'],
      ['Academy', 'Courses', '/academy'],
      ['Partners', 'Partner program', '/partners'],
      ['Support', 'Help centre', '/support'],
    ];
    let previousContent = mainText();
    for (const [label, childLabel, path] of cases) {
      const button = Array.from(nav.querySelectorAll('button')).find(b => b.textContent?.startsWith(label));
      expect(button, `nav button ${label} missing`).toBeTruthy();
      fireEvent.click(button!);
      const panel = screen.getByRole('group', { name: `${label} menu` });
      const child = Array.from(panel.querySelectorAll<HTMLButtonElement>('.site-nav-panel-link')).find(item => item.textContent?.includes(childLabel));
      expect(child, `menu child ${childLabel} missing`).toBeTruthy();
      fireEvent.click(child!);
      // View transitions run through AnimatePresence (mode="wait") — allow
      // the outgoing view's exit animation to finish before asserting.
      await waitFor(() => {
        expect(window.location.pathname, `after choosing ${childLabel}`).toBe(path);
        expect(mainText().length, `${label} rendered empty`).toBeGreaterThan(40);
        expect(mainText(), `${label} did not replace previous page content`).not.toBe(previousContent);
      }, { timeout: 4000 });
      // Let the 0.18s view-transition finish before the next selection.
      await new Promise(resolve => setTimeout(resolve, 250));
      previousContent = mainText();
    }
  }, 15000);

  it('honours explicit deep links and account history destinations', () => {
    go('/');
    const setView = vi.fn();
    const navigate = vi.fn();
    const header = render(<Header currentView="home" setView={setView} openSignUp={vi.fn()} navigate={navigate} />);
    const nav = document.querySelector('nav[aria-label="Primary"]')!;
    const marketsButton = Array.from(nav.querySelectorAll('button')).find(button => button.textContent?.startsWith('Markets'))!;
    fireEvent.click(marketsButton);
    fireEvent.click(screen.getByRole('button', { name: /Live gold prices/ }));
    expect(navigate).toHaveBeenCalledWith('/live-prices/gold');
    header.unmount();

    const accountHeader = render(<Header currentView="dashboard" setView={setView} openSignUp={vi.fn()} user={{ email: 'trader@example.com', name: 'Trader' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Transaction history' }));
    expect(setView).toHaveBeenCalledWith('funding_history');
    accountHeader.unmount();
  });

  it('logo returns home from a subpage', async () => {
    go('/markets');
    render(<App />);
    const header = document.querySelector<HTMLElement>('header.site-header')!;
    fireEvent.click(within(header).getByRole('button', { name: 'Axi home' }));
    expect(window.location.pathname).toBe('/');
    await waitFor(() => expect(document.querySelector('.reference-campaign')).toBeTruthy());
  });

  it('popstate (back/forward) re-syncs the active view', async () => {
    go('/markets');
    render(<App />);
    expect(document.querySelector('.reference-campaign')).toBeNull();
    go('/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    await waitFor(() => expect(document.querySelector('.reference-campaign')).toBeTruthy());
  });

  it('footer deep links land on routed pages (no dead navigation)', () => {
    go('/');
    render(<App />);
    const footer = document.querySelector('footer')!;
    const clickFooter = (name: string) => {
      const button = Array.from(footer.querySelectorAll('button')).find(b => b.textContent?.trim() === name);
      expect(button, `footer button ${name} missing`).toBeTruthy();
      fireEvent.click(button!);
    };
    clickFooter('Download MT4');
    expect(window.location.pathname).toBe('/mt4');
    expect(mainText()).toContain('MetaTrader 4');
    clickFooter('Payment Methods');
    // /funds is the canonical funding path; /deposit is a legacy alias that
    // renders the same screen. The footer links to the canonical one.
    expect(window.location.pathname).toBe('/funds');
    clickFooter('Tools');
    expect(window.location.pathname).toBe('/tools');
  });

  it('renders no bare internal anchors (would force full page reloads)', () => {
    const ALLOWED = new Set([
      '/int/trade/cfds', '/int/trade/perpetual-futures', '/int/trade/cryptocurrencies/spot',
      // A plain view route used as an in-page shortcut in AccountsView; its
      // click handler calls setView('fees') and preventDefault.
      '/fees',
    ]);
    // Generated detail routes (/markets/<category>[/<symbol>], /insights/<slug>,
    // /insights/category/<cat>) are anchors too — but each carries an onClick
    // handler that calls preventDefault and routes in-app, the same contract as
    // the three product landings above. A reload would only happen if the
    // handler were missing, so assert the handler is present rather than
    // listing hundreds of generated URLs.
    const GENERATED = /^\/(markets\/[a-z]+(\/[a-z0-9]+)?|insights\/.+|platforms\/[a-z0-9-]+|live-prices\/[a-z0-9-]+|academy\/[a-z-]+|tools\/[a-z-]+|company\/[a-z-]+|funds\/[a-z-]+|demo-account|accounts\/islamic-account)$/;
    for (const path of ['/', '/signup', '/funds', '/insights', '/support', '/select', '/academy']) {
      go(path);
      const { unmount } = render(<App />);
      const bare = Array.from(document.querySelectorAll('a[href^="/"]'));
      for (const anchor of bare) {
        const href = anchor.getAttribute('href')!;
        if (GENERATED.test(href)) {
          expect(
            anchor.getAttribute('data-spa'),
            `generated route anchor ${href} on ${path} is missing its in-app handler marker`
          ).toBe('true');
          continue;
        }
        expect(ALLOWED.has(href), `bare internal anchor href="${href}" on ${path}`).toBe(true);
      }
      unmount();
    }
  });
});

describe('desktop dropdown menu', () => {
  it('opens on hover, child link navigates, panel closes', () => {
    go('/');
    render(<App />);
    const nav = document.querySelector('nav[aria-label="Primary"]')!;
    const marketsButton = Array.from(nav.querySelectorAll('button')).find(b => b.textContent?.startsWith('Markets'))!;
    fireEvent.mouseOver(marketsButton);
    const panel = screen.getByRole('group', { name: 'Markets menu' });
    expect(within(panel).getAllByRole('button').length).toBeGreaterThanOrEqual(4);
    expect(marketsButton.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(within(panel).getByRole('button', { name: /Economic calendar/ }));
    expect(window.location.pathname).toBe('/economic-calendar');
    expect(screen.queryByRole('group', { name: 'Markets menu' })).toBeNull();
    expect(marketsButton.getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape closes the dropdown', () => {
    go('/');
    render(<App />);
    const nav = document.querySelector('nav[aria-label="Primary"]')!;
    const platformsButton = Array.from(nav.querySelectorAll('button')).find(b => b.textContent?.startsWith('Platforms'))!;
    fireEvent.mouseOver(platformsButton);
    expect(screen.getByRole('group', { name: 'Platforms menu' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Platforms menu' })).toBeNull();
  });
});

describe('mobile menu', () => {
  it('opens as a drill-down menu, locks scroll, navigates, closes', () => {
    go('/');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const panel = screen.getByRole('navigation', { name: 'Mobile' });
    expect(document.body.style.overflow).toBe('hidden');

    // Top level shows the category drop-downs (reference drawer behaviour).
    fireEvent.click(within(panel).getByRole('button', { name: 'Markets' }));
    expect(within(panel).getByRole('button', { name: 'Economic calendar' })).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Back' }));

    // Options live under each menu drop-down.
    expect(within(panel).queryByRole('button', { name: 'MetaTrader 5' })).toBeNull();
    fireEvent.click(within(panel).getByRole('button', { name: 'Platforms' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'MetaTrader 5' }));
    expect(window.location.pathname).toBe('/mt5');
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(mainText()).toContain('MetaTrader 5');
  });

  it('Escape closes the panel', () => {
    go('/');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('navigation', { name: 'Mobile' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'Mobile' })).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('sign up flow', () => {
  it('dialog opens, country selected, continue lands on account creation', async () => {
    go('/');
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /Open account/i })[0]);
    const dialog = document.querySelector('dialog.reference-signup') as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    // Custom picker (CountrySelect): open the trigger, click a country row.
    fireEvent.click(within(dialog).getByText('Select your country'));
    fireEvent.click(await within(dialog).findByText(COUNTRIES[0]));

    fireEvent.submit(dialog.querySelector('form')!);

    expect(window.location.pathname).toBe('/signup');
    expect(mainText().length).toBeGreaterThan(40);
    expect(document.querySelector('dialog.reference-signup')).toBeNull();
  });

  it('dialog closes via its close button', () => {
    go('/');
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /Open account/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Close account dialog' }));
    expect(document.querySelector('dialog.reference-signup')).toBeNull();
  });
});

describe('login + password recovery', () => {
  it('login form validates, toggles password visibility, surfaces auth errors', async () => {
    go('/login');
    render(<App />);
    const email = screen.getByLabelText('Email address');
    const password = screen.getByLabelText('Password');
    fireEvent.change(email, { target: { value: 'trader@example.com' } });
    fireEvent.change(password, { target: { value: 'secret123' } });

    expect(password.getAttribute('type')).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password').getAttribute('type')).toBe('text');

    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    // Shown in the inline error banner AND the new toast stack.
    await waitFor(() => {
      expect(screen.getAllByText('Invalid email or password.').length).toBeGreaterThan(0);
    });
    expect(window.location.pathname).toBe('/login');
  });

  it('login blocks short passwords before any request', () => {
    go('/login');
    render(<App />);
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    expect(screen.getByText('Password must be at least 8 characters.')).toBeTruthy();
  });

  it('forgot-password modal validates and completes the request', async () => {
    go('/login');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByText('Forgot your password?')).toBeTruthy();

    const input = screen.getByPlaceholderText('you@example.com');
    fireEvent.change(input, { target: { value: 'not-an-email' } });
    fireEvent.submit(screen.getByText('Forgot your password?').closest('form')!);
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();

    fireEvent.change(input, { target: { value: 'trader@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send reset code/ }));
    await screen.findByText('Set a new password');
  });
});

describe('carousels and live elements', () => {
  it('hero carousel controls switch slides', () => {
    go('/');
    render(<App />);
    const campaign = document.querySelector('.reference-campaign')!;
    expect(campaign.getAttribute('data-campaign')).toBe('runner');
    fireEvent.click(screen.getByRole('button', { name: '2. Axi Copy Trading' }));
    expect(campaign.getAttribute('data-campaign')).toBe('copy');
    fireEvent.click(screen.getByRole('button', { name: '4. Trading tools' }));
    expect(campaign.getAttribute('data-campaign')).toBe('ai');
  });

  it('market ribbon pause toggle works', () => {
    go('/');
    render(<App />);
    const viewport = document.querySelector('.market-ribbon-viewport')!;
    expect(viewport.getAttribute('data-paused')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Pause quote scrolling' }));
    expect(viewport.getAttribute('data-paused')).toBe('true');
    expect(screen.getByRole('button', { name: 'Resume quote scrolling' })).toBeTruthy();
  });

  it('product category tabs switch', () => {
    go('/');
    render(<App />);
    const perpsTab = screen.getByRole('button', { name: '///Crypto perpetuals' });
    expect(perpsTab.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(perpsTab);
    expect(perpsTab.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: '///CFDs' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('blog rail opens an insight with its byline', () => {
    go('/');
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Axi Announces DP World Tour Partnership/ }));
    expect(screen.getByRole('heading', { name: 'Axi Announces DP World Tour Partnership' })).toBeTruthy();
    expect(screen.getByText('byAxi Team')).toBeTruthy();
  });
});
