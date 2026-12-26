import { useState, useEffect, useRef } from 'react';
import { Menu, X, User, ChevronDown, ChevronRight, ChevronLeft, ArrowUpRight, Search } from 'lucide-react';
import AxiLogo from './AxiLogo';
import { LanguageSelector, T } from '../i18n/LanguageContext';

interface HeaderProps {
  currentView: string;
  setView: (view: any) => void;
  openSignUp: () => void;
  user?: any;
  login?: () => void;
  logout?: () => void;
  isDarkMode?: boolean;
  toggleDarkMode?: () => void;
  /** False until the first session check resolves, so we never flash "Log in". */
  sessionChecked?: boolean;
  sessionUnavailable?: boolean;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  openQuickDeposit?: () => void;
  openCommand?: () => void;
  balance?: number;
  liveBalance?: number;
  /** Navigate to a section detail URL (platform guides, live prices, glossary…). */
  navigate?: (path: string) => void;
}

interface NavChild { label: string; view: string; desc: string; path?: string; }
interface NavItem {
  label: string;
  view: string;
  kicker: string;
  children: NavChild[];
  feature: { title: string; body: string; cta: string; view: string };
}

// Reference-mapped site map: every group carries micro-descriptions for the
// desktop mega-panel and a featured card, plus kickers in the axi /// style.
const NAV_ITEMS: NavItem[] = [
  { label: 'Markets', view: 'markets', kicker: 'MARKETS',
    feature: { title: 'Explore available markets', body: 'Browse supported instruments and current market quotes.', cta: 'View all markets', view: 'markets' },
    children: [
      { label: 'Market explorer', view: 'assets', desc: 'Search and filter all instruments' },
      { label: 'Trading terminal', view: 'trading', desc: 'Chart, watchlist and order ticket' },
      { label: 'Trading bot', view: 'bot', desc: 'Automated strategies, demo & live' },
      { label: 'CFDs', view: 'cfds', desc: 'Forex, indices, commodities' },
      { label: 'Perpetuals', view: 'perpetuals', desc: '24/7 perps, no expiry' },
      { label: 'Spot crypto', view: 'spot', desc: 'BTC, ETH and top tokens' },
      { label: 'Economic calendar', view: 'economic_calendar', desc: 'Every high-impact release' },
      { label: 'Live gold prices', view: 'markets', path: '/live-prices/gold', desc: 'Live XAU/USD price' },
      { label: 'Live oil prices', view: 'markets', path: '/live-prices/oil', desc: 'WTI, Brent, NatGas' },
      { label: 'Live spreads', view: 'markets', path: '/live-prices/spreads', desc: 'Current spread on every market' },
    ]},
  { label: 'Platforms', view: 'platforms', kicker: 'PLATFORMS',
    feature: { title: 'Choose your platform', body: 'Explore available trading platforms and account access.', cta: 'Compare platforms', view: 'platforms' },
    children: [
      { label: 'Platform overview', view: 'platforms', desc: 'Find your terminal' },
      { label: 'MetaTrader 4', view: 'mt4', desc: 'The industry classic' },
      { label: 'MetaTrader 5', view: 'mt5', desc: 'Multi-asset powerhouse' },
      { label: 'Web terminal', view: 'trading', desc: 'Trade in your browser — live prices & orders' },
      { label: 'Mobile trading', view: 'platforms', path: '/platforms/mobile', desc: 'iOS & Android apps' },
      { label: 'MCP for MT5', view: 'platforms', path: '/trading-platforms/mcp', desc: 'Connect Claude to your MT5 account' },
      { label: 'Platform guides', view: 'platforms', path: '/platforms/metatrader-4', desc: 'Everything on each platform' },
    ]},
  { label: 'Accounts', view: 'accounts', kicker: 'ACCOUNTS',
    feature: { title: 'Explore trading accounts', body: 'Review account options and their published terms.', cta: 'Get started', view: 'accounts' },
    children: [
      { label: 'Account types', view: 'accounts', desc: 'Standard, Pro and Elite' },
      { label: 'Axi Select', view: 'select', desc: 'Up to $1M funded capital' },
      { label: 'Copy Trading', view: 'copy_trading', desc: 'Follow verified strategies' },
      { label: 'Trading fees', view: 'fees', desc: 'Spreads, commissions, costs' },
      { label: 'Islamic account', view: 'accounts', path: '/accounts/islamic-account', desc: 'Swap-free terms' },
      { label: 'Demo account', view: 'dashboard', path: '/demo-account', desc: 'Practise with no risk' },
      { label: 'Log in', view: 'login', desc: 'Access your trading account' },
    ]},
  { label: 'Funds', view: 'funds', kicker: 'FUNDS',
    feature: { title: 'Manage your funds', body: 'Review available deposit and withdrawal methods.', cta: 'Deposit funds', view: 'deposit' },
    children: [
      { label: 'Funding overview', view: 'funds', desc: 'Deposits, withdrawals, history' },
      { label: 'Deposit', view: 'deposit', desc: 'Add funds to your account' },
      { label: 'Transaction history', view: 'funding_history', desc: 'Every movement, one ledger' },
    ]},
  { label: 'Tools', view: 'tools', kicker: 'TOOLS',
    feature: { title: 'Sharpen your edge', body: 'Calculators, calendars and VPS hosting for serious traders.', cta: 'Explore tools', view: 'tools' },
    children: [
      { label: 'Trading tools', view: 'tools', desc: 'Calculators and scanners' },
      { label: 'Trading simulator', view: 'tools', path: '/tools/simulator', desc: 'Practise on the terminal' },
      { label: 'Holidays calendar', view: 'tools', path: '/tools/holidays-calendar', desc: 'Market closures' },
      { label: 'Dividend schedule', view: 'tools', path: '/tools/dividend-schedule', desc: 'Ex-dividend dates' },
      { label: 'Contract rollovers', view: 'tools', path: '/tools/contract-rollovers', desc: 'Futures roll dates' },
      { label: 'Forex VPS', view: 'forex_vps', desc: 'Ultra-low latency hosting' },
    ]},
  { label: 'Academy', view: 'academy', kicker: 'ACADEMY',
    feature: { title: 'Learn about the markets', body: 'Explore educational resources and market insights.', cta: 'Start learning', view: 'academy' },
    children: [
      { label: 'Courses', view: 'academy', desc: 'Structured trading courses' },
      { label: 'Trading glossary', view: 'academy', path: '/academy/glossary', desc: 'Plain-language terms' },
      { label: 'Crypto glossary', view: 'academy', path: '/academy/crypto-glossary', desc: 'Digital asset terms' },
      { label: 'Webinars', view: 'academy', path: '/academy/webinars', desc: 'On-demand sessions' },
      { label: 'eBooks', view: 'academy', path: '/academy/ebooks', desc: 'Free downloadable guides' },
      { label: 'Insights', view: 'blog', desc: 'Daily market read' },
      { label: 'Getting started', view: 'getting_started', desc: 'Three steps to your first trade' },
    ]},
  { label: 'Partners', view: 'partners', kicker: 'PARTNERS',
    feature: { title: 'Partner with us', body: 'Explore partnership information and available programmes.', cta: 'Partner with us', view: 'partners' },
    children: [
      { label: 'Partner program', view: 'partners', desc: 'IB and affiliate rebates' },
      { label: 'Promotions', view: 'promotions', desc: 'Bonuses and campaigns' },
    ]},
  { label: 'Support', view: 'support', kicker: 'SUPPORT',
    feature: { title: 'Help when you need it', body: 'Find account assistance, support and important information.', cta: 'Get help', view: 'support' },
    children: [
      { label: 'Help centre', view: 'support', desc: 'Answers in seconds' },
      { label: 'Contact us', view: 'support', path: '/company/contact', desc: 'Reach the team' },
      { label: 'About us', view: 'about', desc: 'The broker behind the edge' },
      { label: 'Careers', view: 'about', path: '/company/careers', desc: 'Join the team' },
      { label: 'Sponsorship', view: 'about', path: '/company/sponsorship', desc: 'Man City & DP World partnerships' },
      { label: 'Legal', view: 'legal', desc: 'Policies and disclosures' },
    ]},
];

/**
 * "Log in" belongs in the nav only while signed out. Leaving it in the signed-in
 * menu was a visible contradiction: the customer is looking at their account and
 * the site still offers to let them log in.
 */
function visibleChildren(item: NavItem, signedIn: boolean) {
  return signedIn ? item.children.filter(child => child.view !== 'login') : item.children;
}

export default function Header({ currentView, setView, openSignUp, user, sessionChecked = true, sessionUnavailable = false, openCommand, logout, isDarkMode, toggleDarkMode, navigate }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement | null>(null);

  // Close the account menu on an outside click or Escape, the way a real menu behaves.
  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (event: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);
  const [mobileGroup, setMobileGroup] = useState<number | null>(null);
  const [openMenu, setOpenMenu] = useState<number | null>(null);

  // Escape closes whichever menu is open.
  useEffect(() => {
    if (openMenu === null && !mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpenMenu(null); setMobileOpen(false); setMobileGroup(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu, mobileOpen]);

  // Reset the drill-down whenever the panel closes.
  useEffect(() => { if (!mobileOpen) setMobileGroup(null); }, [mobileOpen]);

  // Lock background scroll while the mobile panel is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [mobileOpen]);

  // Any navigation closes the desktop dropdown.
  useEffect(() => { setOpenMenu(null); }, [currentView]);

  return (
    <header className="site-header sticky top-0 z-50 relative">
      <div className="home-shell">
        <div className="flex items-center justify-between h-16 sm:h-[72px]">
          <button onClick={() => setView('home')} className="flex items-center shrink-0" aria-label="Axi home">
            <AxiLogo variant="red" size="md" />
          </button>

          <nav className="hidden xl:flex items-center gap-1" aria-label="Primary">
            {NAV_ITEMS.map((item, i) => (
              <div
                key={item.label}
                className="relative"
                onMouseEnter={() => setOpenMenu(i)}
                onMouseLeave={() => setOpenMenu(prev => (prev === i ? null : prev))}
                onFocusCapture={() => setOpenMenu(i)}
                onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpenMenu(null); }}
              >
                <button
                  onClick={() => setOpenMenu(prev => (prev === i ? null : i))}
                  aria-expanded={openMenu === i}
                  aria-haspopup="true"
                  aria-controls={openMenu === i ? `nav-panel-${i}` : undefined}
                  className={`nav-trigger px-3 py-2 text-[0.9rem] font-medium transition-colors inline-flex items-center gap-1 ${currentView === item.view ? 'text-white' : 'text-white/80 hover:text-white'}`}
                >
                  {<T>{item.label}</T>}
                  <ChevronDown size={13} aria-hidden="true" className={`transition-transform duration-200 ${openMenu === i ? 'rotate-180' : ''}`} />
                </button>
              </div>
            ))}
          </nav>

          {/* The mega-panel is a sibling of <nav>, inside <header>, so it can span
              the full header width the way axi.com's does. It used to be a child of
              the per-item wrapper, which is position:relative and shrink-to-fit —
              the panel could never be wider than its nav item, and a full-width
              panel there would also have been clipped. */}
          {openMenu !== null && (() => {
            const item = NAV_ITEMS[openMenu];
            if (!item) return null;
            return (
              <div id={`nav-panel-${openMenu}`} role="group" aria-label={`${item.label} menu`} className="site-nav-panel">
                <div className="home-shell">
                  <div className="site-nav-panel-head">
                    <span className="site-nav-panel-kicker">{item.kicker}</span>
                  </div>
                  <div className="site-nav-panel-grid">
                    <div className="site-nav-panel-links">
                      {visibleChildren(item, Boolean(user)).map(child => (
                        <button
                          key={`${child.view}-${child.label}`}
                          type="button"
                          onClick={() => {
                            if (child.path && navigate) navigate(child.path);
                            else setView(child.view);
                            setOpenMenu(null);
                          }}
                          className="site-nav-panel-link"
                        >
                          <span className="site-nav-panel-title">{child.label}</span>
                          <span className="site-nav-panel-desc">{child.desc}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => { setView(item.feature.view); setOpenMenu(null); }}
                      className="site-nav-panel-feature"
                    >
                      <span className="site-nav-panel-feature-kicker">Featured</span>
                      <span className="site-nav-panel-feature-title">{item.feature.title}</span>
                      <span className="site-nav-panel-feature-body">{item.feature.body}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSelector wrapperClassName="hidden min-[1440px]:block max-w-[132px]" className="w-full rounded-full border border-white/20 bg-white/10 px-2 py-1.5 text-xs font-semibold text-white outline-none" />
            {openCommand && (
              <button
                onClick={openCommand}
                aria-label="Search (Ctrl+K)"
                title="Search (Ctrl+K)"
                className="hidden lg:inline-flex items-center gap-2 pl-3 pr-2 py-2 rounded-full text-white/70 hover:text-white hover:bg-white/10 border border-white/10 transition-colors text-xs font-semibold"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                <kbd className="font-sans text-[10px] text-white/40 border border-white/15 rounded px-1 py-px">⌘K</kbd>
              </button>
            )}
            {user ? (
              <>
                <button onClick={() => setView('dashboard')} className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-white hover:bg-white/10 transition-colors">
                  <User className="w-4 h-4" />
                  <span className="hidden md:inline"><T>Dashboard</T></span>
                </button>
                {/*
                  One place for everything personal. Previously the only way to
                  reach the profile was to find it inside the workspace, and the
                  mobile menu offered nothing but "Dashboard" and "Deposit".
                */}
                <div className="relative hidden sm:block" ref={accountRef}>
                  <button
                    onClick={() => setAccountOpen(o => !o)}
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                    aria-label="Account menu"
                    className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1.5 rounded-full text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-[#E3000F] text-[0.7rem] font-bold uppercase">
                      {String(user?.email || user?.name || 'A').slice(0, 1)}
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${accountOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  {accountOpen && (
                    <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-[4px] border border-[#E4E4E6] bg-white shadow-xl">
                      <div className="border-b border-[#EEF0F1] px-4 py-3">
                        <p className="truncate text-[0.8rem] font-medium text-[#131315]">{String(user?.displayName || user?.name || 'Your account')}</p>
                        <p className="truncate text-[0.72rem] text-[#8A8A8E]">{String(user?.email || '')}</p>
                      </div>
                      {[
                        { label: 'Profile and preferences', view: 'profile' },
                        { label: 'Funding', view: 'funds' },
                        { label: 'Trading accounts', view: 'accounts' },
                        { label: 'Transaction history', view: 'funding_history' },
                        { label: 'Help and support', view: 'support' },
                      ].map(item => (
                        <button
                          key={item.view}
                          role="menuitem"
                          onClick={() => { setView(item.view); setAccountOpen(false); }}
                          className="block w-full px-4 py-2.5 text-left text-[0.82rem] text-[#3D3D42] hover:bg-[#F9F9F9]"
                        >
                          <T>{item.label}</T>
                        </button>
                      ))}
                      {toggleDarkMode && (
                        <button
                          role="menuitem"
                          onClick={() => { toggleDarkMode(); }}
                          className="flex w-full items-center justify-between border-t border-[#EEF0F1] px-4 py-2.5 text-left text-[0.82rem] text-[#3D3D42] hover:bg-[#F9F9F9]"
                        >
                          <T>Dark mode</T>
                          <span className={`h-4 w-7 rounded-full transition-colors ${isDarkMode ? 'bg-[#E3000F]' : 'bg-[#DCDCE0]'}`} aria-hidden="true" />
                        </button>
                      )}
                      {logout && (
                        <button
                          role="menuitem"
                          onClick={() => { setAccountOpen(false); void logout(); }}
                          className="block w-full border-t border-[#EEF0F1] px-4 py-2.5 text-left text-[0.82rem] text-[#A01B1B] hover:bg-[#FDF2F2]"
                        >
                          <T>Sign out</T>
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <button onClick={() => setView('deposit')} className="hidden sm:inline-flex px-5 py-2.5 rounded-full text-sm font-semibold bg-[#E3000F] text-white hover:bg-[#B5000B] transition-colors">
                  <T>Deposit</T>
                </button>
              </>
            ) : sessionChecked === false || sessionUnavailable ? (
              /* Never turn an unknown session into a signed-out prompt. */
              <div className="hidden items-center gap-2 sm:flex" aria-hidden={sessionUnavailable ? undefined : true} role={sessionUnavailable ? 'status' : undefined}>
                {sessionUnavailable
                  ? <span className="text-xs font-semibold text-white/60">Session unavailable</span>
                  : <span className="h-9 w-24 animate-pulse rounded-full bg-white/10" />}
              </div>
            ) : (
              <>
                {/* Reference treatment: "Log in" is a white ghost button with dark
                    text beside the red "Open Account" pill, not bare white text. */}
                <button onClick={() => setView('login')} className="hidden whitespace-nowrap rounded-md border border-white/70 bg-white px-4 py-2 text-sm font-semibold text-[#131316] transition-colors hover:bg-white/90 sm:inline-flex">
                  <T>Log in</T>
                </button>
                <button onClick={openSignUp} className="inline-flex whitespace-nowrap rounded-md bg-[#E3000F] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#B5000B] sm:px-5">
                  <T>Open account</T>
                </button>
              </>
            )}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="xl:hidden p-2 rounded-full text-white hover:bg-white/10 transition-colors"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <nav id="mobile-menu" aria-label="Mobile" className="xl:hidden mobile-menu-panel border-t border-white/10 overflow-y-auto max-h-[calc(100vh-4.5rem)]">
          <div className="home-shell py-5">
            <LanguageSelector wrapperClassName="mb-4 w-full xl:hidden" align="left" className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white" />
            {mobileGroup === null ? (
              <>
                {/* Reference order: top-level rows first, then search, then the
                    side-by-side Log in / Open account pair. */}
                <div>
                  {NAV_ITEMS.map((item, i) => (
                    <button
                      key={item.label}
                      onClick={() => setMobileGroup(i)}
                      className="w-full flex items-center justify-between px-2 py-[1.15rem] text-[1.2rem] font-medium text-white/90 hover:text-white border-b border-white/[0.08] transition-colors"
                    >
                      {<T>{item.label}</T>}
                      <ChevronRight className="w-5 h-5 text-white/40" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                {openCommand && (
                  <button
                    onClick={() => { setMobileOpen(false); openCommand(); }}
                    className="w-full mt-5 text-left px-4 py-3.5 rounded-2xl text-sm font-semibold text-white/80 hover:text-white bg-white/[0.06] hover:bg-white/10 border border-white/10 flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-2.5"><Search className="w-4 h-4" aria-hidden="true" /> <T>Search</T></span>
                    <kbd className="font-sans text-[10px] text-white/40 border border-white/15 rounded px-1.5 py-0.5">⌘K</kbd>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  onClick={() => setMobileGroup(null)}
                  className="flex items-center gap-1.5 px-2 mb-3 text-sm font-bold text-white/70 hover:text-white transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" /> <T>Back</T>
                </button>
                <div className="flex items-center justify-between px-2 mb-1">
                  <span className="mobile-menu-kicker">///{NAV_ITEMS[mobileGroup].kicker}</span>
                  <span className="mobile-menu-count" aria-hidden="true">{String(visibleChildren(NAV_ITEMS[mobileGroup], Boolean(user)).length).padStart(2, '0')}</span>
                </div>
                <h2 className="px-2 text-[1.6rem] font-bold text-white tracking-tight mb-3"><T>{NAV_ITEMS[mobileGroup].label}</T></h2>
                <div className="space-y-1">
                  {visibleChildren(NAV_ITEMS[mobileGroup], Boolean(user)).map((child, childIdx) => (
                    <button
                      key={`${child.view}-${child.label}`}
                      onClick={() => {
                        if (child.path && navigate) navigate(child.path);
                        else setView(child.view);
                        setMobileOpen(false);
                      }}
                      className={`w-full text-left px-3 py-3.5 rounded-xl text-[15px] font-medium transition-colors flex items-center gap-3 ${currentView === child.view ? 'text-[#FF5A66] bg-white/[0.06]' : 'text-white/70 hover:text-white hover:bg-white/5'}`}
                    >
                      <span className="mobile-menu-index" aria-hidden="true">{String(childIdx + 1).padStart(2, '0')}</span>
                      <T>{child.label}</T>
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="border-t border-white/10 pt-4 mt-6 space-y-2.5">
              <div className="flex items-center justify-between px-4 py-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-white/55"><T>Language</T></span>
                <LanguageSelector wrapperClassName="max-w-[150px]" className="w-full rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white outline-none" />
              </div>
              {user ? (
                <>
                  <div className="mb-2 px-4 py-3 rounded-xl bg-white/5">
                    <p className="truncate text-sm font-semibold text-white">{String(user?.displayName || user?.name || 'Your account')}</p>
                    <p className="truncate text-xs text-white/50">{String(user?.email || '')}</p>
                  </div>
                  {[
                    { label: 'Dashboard', view: 'dashboard' },
                    { label: 'Profile and preferences', view: 'profile' },
                    { label: 'Funding', view: 'funds' },
                    { label: 'Trading accounts', view: 'accounts' },
                    { label: 'Transaction history', view: 'funding_history' },
                    { label: 'Help and support', view: 'support' },
                  ].map(item => (
                    <button key={item.view} onClick={() => { setView(item.view); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-white/85 hover:text-white hover:bg-white/5"><T>{item.label}</T></button>
                  ))}
                  {toggleDarkMode && (
                    <button onClick={toggleDarkMode} className="flex w-full items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold text-white/85 hover:text-white hover:bg-white/5">
                      <T>Dark mode</T>
                      <span className={`h-4 w-7 rounded-full ${isDarkMode ? 'bg-[#E3000F]' : 'bg-white/25'}`} aria-hidden="true" />
                    </button>
                  )}
                  {logout && (
                    <button onClick={() => { setMobileOpen(false); void logout(); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-[#FF8A8A] hover:bg-white/5"><T>Sign out</T></button>
                  )}
                  <button onClick={() => { setView('deposit'); setMobileOpen(false); }} className="mt-2 w-full text-left px-4 py-3.5 rounded-xl text-sm font-bold text-white bg-[#E3000F] text-center"><T>Deposit</T></button>
                </>
              ) : sessionChecked === false || sessionUnavailable ? (
                <div className="px-4 py-6 text-center text-sm text-white/50" role="status">
                  {sessionUnavailable ? 'Session check unavailable; retrying…' : 'Checking your session…'}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => { setView('login'); setMobileOpen(false); }} className="px-4 h-12 rounded-xl text-sm font-bold text-[#16161A] bg-white hover:bg-slate-100 transition-colors flex items-center justify-center"><T>Log in</T></button>
                    <button onClick={() => { openSignUp(); setMobileOpen(false); }} className="px-4 h-12 rounded-xl text-sm font-bold text-white bg-[#E3000F] text-center shadow-[0_12px_30px_-14px_rgba(227,0,15,0.9)] flex items-center justify-center"><T>Open account</T></button>
                  </div>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
