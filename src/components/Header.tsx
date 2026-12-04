import { useState, useEffect } from 'react';
import { Menu, X, User, ChevronDown, ArrowUpRight, Search } from 'lucide-react';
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

interface NavChild { label: string; view: string; }
interface NavItem { label: string; view: string; children?: NavChild[]; }

const NAV_ITEMS: NavItem[] = [
  { label: 'Markets', view: 'markets', children: [
    { label: 'All markets', view: 'markets' },
    { label: 'CFDs', view: 'cfds' },
    { label: 'Perpetuals', view: 'perpetuals' },
    { label: 'Spot crypto', view: 'spot' },
    { label: 'Economic calendar', view: 'economic_calendar' },
  ]},
  { label: 'Platforms', view: 'platforms', children: [
    { label: 'Platform overview', view: 'platforms' },
    { label: 'MetaTrader 4', view: 'mt4' },
    { label: 'MetaTrader 5', view: 'mt5' },
    { label: 'WebTrader', view: 'webtrade' },
  ]},
  { label: 'Accounts', view: 'accounts', children: [
    { label: 'Account types', view: 'accounts' },
    { label: 'Axi Select', view: 'select' },
    { label: 'Log in', view: 'login' },
  ]},
  { label: 'Funds', view: 'funds', children: [
    { label: 'Funding overview', view: 'funds' },
    { label: 'Deposit', view: 'deposit' },
    { label: 'Transaction history', view: 'funding_history' },
  ]},
  { label: 'Tools', view: 'tools', children: [
    { label: 'Trading tools', view: 'tools' },
    { label: 'Economic calendar', view: 'economic_calendar' },
    { label: 'Forex VPS', view: 'forex_vps' },
  ]},
  { label: 'Academy', view: 'academy', children: [
    { label: 'Courses', view: 'academy' },
    { label: 'Insights', view: 'blog' },
  ]},
  { label: 'Partners', view: 'partners', children: [
    { label: 'Partner program', view: 'partners' },
    { label: 'Promotions', view: 'promotions' },
  ]},
  { label: 'Support', view: 'support', children: [
    { label: 'Help centre', view: 'support' },
    { label: 'About us', view: 'about' },
    { label: 'Legal', view: 'legal' },
  ]},
];

export default function Header({ currentView, setView, openSignUp, user, openCommand }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<number | null>(null);

  // Escape closes whichever menu is open.
  useEffect(() => {
    if (openMenu === null && !mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpenMenu(null); setMobileOpen(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu, mobileOpen]);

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
                onMouseEnter={() => item.children && setOpenMenu(i)}
                onMouseLeave={() => setOpenMenu(prev => (prev === i ? null : prev))}
                onFocusCapture={() => item.children && setOpenMenu(i)}
                onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpenMenu(null); }}
              >
                <button
                  onClick={() => setView(item.view)}
                  aria-expanded={item.children ? openMenu === i : undefined}
                  aria-haspopup={item.children ? 'true' : undefined}
                  aria-controls={item.children && openMenu === i ? `nav-panel-${i}` : undefined}
                  className={`px-3 py-2 rounded-full text-[0.9rem] font-semibold transition-colors inline-flex items-center gap-1 ${currentView === item.view ? 'text-white bg-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'}`}
                >
                  {item.label}
                  {item.children && (
                    <ChevronDown size={13} aria-hidden="true" className={`transition-transform duration-200 ${openMenu === i ? 'rotate-180' : ''}`} />
                  )}
                </button>
                {item.children && openMenu === i && (
                  <div id={`nav-panel-${i}`} role="group" aria-label={`${item.label} menu`} className="site-nav-panel">
                    {item.children.map(child => (
                      <button
                        key={`${child.view}-${child.label}`}
                        type="button"
                        onClick={() => { setView(child.view); setOpenMenu(null); }}
                        className="site-nav-panel-link"
                      >
                        <span>{child.label}</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </button>
                    ))}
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
                className="hidden lg:inline-flex items-center justify-center p-2.5 rounded-full text-white/70 hover:text-white hover:bg-white/10 border border-white/10 transition-colors"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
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
        <nav id="mobile-menu" aria-label="Mobile" className="lg:hidden bg-[#0C0C0D] border-t border-white/10 overflow-y-auto max-h-[calc(100vh-4.5rem)]">
          <div className="home-shell py-4 space-y-1">
            {openCommand && (
              <button
                onClick={() => { setMobileOpen(false); openCommand(); }}
                className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-white/75 hover:text-white hover:bg-white/5 flex items-center gap-2"
              >
                <Search className="w-4 h-4" aria-hidden="true" /> Search
              </button>
            )}
            {NAV_ITEMS.map(item => (
              <div key={item.label}>
                <button
                  onClick={() => { setView(item.view); setMobileOpen(false); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${currentView === item.view ? 'text-white bg-white/10' : 'text-white/75 hover:text-white hover:bg-white/5'}`}
                >
                  {item.label}
                </button>
                {item.children && (
                  <div className="ml-6 pl-3 my-1 space-y-0.5 border-l border-white/10">
                    {item.children.map(child => (
                      <button
                        key={`${child.view}-${child.label}`}
                        onClick={() => { setView(child.view); setMobileOpen(false); }}
                        className="w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium text-white/55 hover:text-white hover:bg-white/5 transition-colors"
                      >
                        {child.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="border-t border-white/10 pt-3 mt-3 space-y-2">
              {user ? (
                <>
                  <button onClick={() => { setView('dashboard'); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-white/75 hover:text-white hover:bg-white/5">Dashboard</button>
                  <button onClick={() => { setView('deposit'); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#E3000F]">Deposit</button>
                </>
              ) : (
                <>
                  <button onClick={() => { setView('login'); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-white/75 hover:text-white hover:bg-white/5">Log in</button>
                  <button onClick={() => { openSignUp(); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#E3000F]">Open account</button>
                </>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
