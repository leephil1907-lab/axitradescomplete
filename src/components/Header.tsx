import { useState, useEffect } from 'react';
import { Menu, X, User, ChevronDown, ChevronRight, ChevronLeft, ArrowUpRight, Search } from 'lucide-react';
import AxiLogo from './AxiLogo';

interface HeaderProps {
  currentView: string;
  setView: (view: any) => void;
  openSignUp: () => void;
  user?: any;
  login?: () => void;
  logout?: () => void;
  isDarkMode?: boolean;
  toggleDarkMode?: () => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  openQuickDeposit?: () => void;
  openCommand?: () => void;
  balance?: number;
  liveBalance?: number;
}

interface NavChild { label: string; view: string; desc: string; }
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
      { label: 'All markets', view: 'markets', desc: 'Every instrument in one board' },
      { label: 'CFDs', view: 'cfds', desc: 'Forex, indices, commodities' },
      { label: 'Perpetuals', view: 'perpetuals', desc: '24/7 perps, no expiry' },
      { label: 'Spot crypto', view: 'spot', desc: 'BTC, ETH and top tokens' },
      { label: 'Economic calendar', view: 'economic_calendar', desc: 'Every high-impact release' },
    ]},
  { label: 'Platforms', view: 'platforms', kicker: 'PLATFORMS',
    feature: { title: 'Choose your platform', body: 'Explore available trading platforms and account access.', cta: 'Compare platforms', view: 'platforms' },
    children: [
      { label: 'Platform overview', view: 'platforms', desc: 'Find your terminal' },
      { label: 'MetaTrader 4', view: 'mt4', desc: 'The industry classic' },
      { label: 'MetaTrader 5', view: 'mt5', desc: 'Multi-asset powerhouse' },
      { label: 'WebTrader', view: 'webtrade', desc: 'Trade in your browser' },
    ]},
  { label: 'Accounts', view: 'accounts', kicker: 'ACCOUNTS',
    feature: { title: 'Explore trading accounts', body: 'Review account options and their published terms.', cta: 'Get started', view: 'accounts' },
    children: [
      { label: 'Account types', view: 'accounts', desc: 'Standard, Pro and Elite' },
      { label: 'Axi Select', view: 'select', desc: 'Up to $1M funded capital' },
      { label: 'Copy Trading', view: 'copy_trading', desc: 'Follow verified strategies' },
      { label: 'Trading fees', view: 'fees', desc: 'Spreads, commissions, costs' },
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
      { label: 'Forex VPS', view: 'forex_vps', desc: 'Ultra-low latency hosting' },
    ]},
  { label: 'Academy', view: 'academy', kicker: 'ACADEMY',
    feature: { title: 'Learn about the markets', body: 'Explore educational resources and market insights.', cta: 'Start learning', view: 'academy' },
    children: [
      { label: 'Courses', view: 'academy', desc: 'Structured trading courses' },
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
      { label: 'About us', view: 'about', desc: 'The broker behind the edge' },
      { label: 'Legal', view: 'legal', desc: 'Policies and disclosures' },
    ]},
];

export default function Header({ currentView, setView, openSignUp, user, openCommand }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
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
    <header className="site-header sticky top-0 z-50">
      <div className="home-shell">
        <div className="flex items-center justify-between h-16 sm:h-[72px]">
          <button onClick={() => setView('home')} className="flex items-center shrink-0" aria-label="Axi home">
            <AxiLogo variant="white" size="md" />
          </button>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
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
                  className={`nav-trigger px-3 py-2 rounded-full text-[0.9rem] font-semibold transition-colors inline-flex items-center gap-1 ${currentView === item.view ? 'text-white bg-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'}`}
                >
                  {item.label}
                  <ChevronDown size={13} aria-hidden="true" className={`transition-transform duration-200 ${openMenu === i ? 'rotate-180' : ''}`} />
                </button>
                {openMenu === i && (
                  <div id={`nav-panel-${i}`} role="group" aria-label={`${item.label} menu`} className={`site-nav-panel ${i >= NAV_ITEMS.length - 3 ? 'site-nav-panel-end' : ''}`}>
                    <div className="site-nav-panel-head">
                      <span className="site-nav-panel-kicker">///{item.kicker}</span>
                      <span className="site-nav-panel-count">{String(item.children.length).padStart(2, '0')}</span>
                    </div>
                    <div className="site-nav-panel-grid">
                      <div className="site-nav-panel-links">
                        {item.children.map((child, idx) => (
                          <button
                            key={`${child.view}-${child.label}`}
                            type="button"
                            onClick={() => { setView(child.view); setOpenMenu(null); }}
                            className="site-nav-panel-link"
                          >
                            <span className="site-nav-panel-index" aria-hidden="true">{String(idx + 1).padStart(2, '0')}</span>
                            <span className="site-nav-panel-copy">
                              <span className="site-nav-panel-title">{child.label}</span>
                              <span className="site-nav-panel-desc">{child.desc}</span>
                            </span>
                            <ArrowUpRight size={14} aria-hidden="true" className="site-nav-panel-arrow" />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => { setView(item.feature.view); setOpenMenu(null); }}
                        className="site-nav-panel-feature"
                      >
                        <span className="site-nav-panel-feature-kicker">///FEATURED</span>
                        <span className="site-nav-panel-feature-title">{item.feature.title}</span>
                        <span className="site-nav-panel-feature-body">{item.feature.body}</span>
                        <span className="site-nav-panel-feature-cta">
                          {item.feature.cta}
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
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
                  <span className="hidden md:inline">Dashboard</span>
                </button>
                <button onClick={() => setView('deposit')} className="hidden sm:inline-flex px-5 py-2.5 rounded-full text-sm font-semibold bg-[#E3000F] text-white hover:bg-[#B5000B] transition-colors">
                  Deposit
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setView('login')} className="hidden sm:inline-flex px-4 py-2.5 rounded-full text-sm font-semibold text-white hover:bg-white/10 transition-colors">
                  Log in
                </button>
                <button onClick={openSignUp} className="inline-flex px-4 sm:px-5 py-2.5 rounded-full text-sm font-semibold bg-[#E3000F] text-white hover:bg-[#B5000B] transition-colors shadow-[0_10px_24px_-12px_rgba(227,0,15,0.8)]">
                  Open account
                </button>
              </>
            )}
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-full text-white hover:bg-white/10 transition-colors"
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
        <nav id="mobile-menu" aria-label="Mobile" className="lg:hidden mobile-menu-panel border-t border-white/10 overflow-y-auto max-h-[calc(100vh-4.5rem)]">
          <div className="home-shell py-5">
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
                      {item.label}
                      <ChevronRight className="w-5 h-5 text-white/40" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                {openCommand && (
                  <button
                    onClick={() => { setMobileOpen(false); openCommand(); }}
                    className="w-full mt-5 text-left px-4 py-3.5 rounded-2xl text-sm font-semibold text-white/80 hover:text-white bg-white/[0.06] hover:bg-white/10 border border-white/10 flex items-center justify-between transition-colors"
                  >
                    <span className="flex items-center gap-2.5"><Search className="w-4 h-4" aria-hidden="true" /> Search</span>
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
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Back
                </button>
                <div className="flex items-center justify-between px-2 mb-1">
                  <span className="mobile-menu-kicker">///{NAV_ITEMS[mobileGroup].kicker}</span>
                  <span className="mobile-menu-count" aria-hidden="true">{String(NAV_ITEMS[mobileGroup].children.length).padStart(2, '0')}</span>
                </div>
                <h2 className="px-2 text-[1.6rem] font-bold text-white tracking-tight mb-3">{NAV_ITEMS[mobileGroup].label}</h2>
                <div className="space-y-1">
                  {NAV_ITEMS[mobileGroup].children.map((child, childIdx) => (
                    <button
                      key={`${child.view}-${child.label}`}
                      onClick={() => { setView(child.view); setMobileOpen(false); }}
                      className={`w-full text-left px-3 py-3.5 rounded-xl text-[15px] font-medium transition-colors flex items-center gap-3 ${currentView === child.view ? 'text-[#FF5A66] bg-white/[0.06]' : 'text-white/70 hover:text-white hover:bg-white/5'}`}
                    >
                      <span className="mobile-menu-index" aria-hidden="true">{String(childIdx + 1).padStart(2, '0')}</span>
                      {child.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="border-t border-white/10 pt-4 mt-6 space-y-2.5">
              {user ? (
                <>
                  <button onClick={() => { setView('dashboard'); setMobileOpen(false); }} className="w-full text-left px-4 py-3.5 rounded-xl text-sm font-semibold text-white/85 hover:text-white hover:bg-white/5">Dashboard</button>
                  <button onClick={() => { setView('deposit'); setMobileOpen(false); }} className="w-full text-left px-4 py-3.5 rounded-xl text-sm font-bold text-white bg-[#E3000F] text-center">Deposit</button>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => { setView('login'); setMobileOpen(false); }} className="px-4 h-12 rounded-xl text-sm font-bold text-[#16161A] bg-white hover:bg-slate-100 transition-colors flex items-center justify-center">Log in</button>
                    <button onClick={() => { openSignUp(); setMobileOpen(false); }} className="px-4 h-12 rounded-xl text-sm font-bold text-white bg-[#E3000F] text-center shadow-[0_12px_30px_-14px_rgba(227,0,15,0.9)] flex items-center justify-center">Open account</button>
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
