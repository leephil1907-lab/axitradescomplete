import { useState } from 'react';
import { Menu, X, User } from 'lucide-react';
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
  balance?: number;
  liveBalance?: number;
}

const NAV_ITEMS = [
  { label: 'Markets', view: 'markets' },
  { label: 'Platforms', view: 'platforms' },
  { label: 'Accounts', view: 'accounts' },
  { label: 'Funds', view: 'funds' },
  { label: 'Tools', view: 'tools' },
  { label: 'Academy', view: 'academy' },
  { label: 'Partners', view: 'partners' },
  { label: 'Support', view: 'support' },
];

export default function Header({ currentView, setView, openSignUp, user }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="site-header sticky top-0 z-50">
      <div className="home-shell">
        <div className="flex items-center justify-between h-16 sm:h-[72px]">
          <button onClick={() => setView('home')} className="flex items-center shrink-0" aria-label="Axi home">
            <AxiLogo variant="white" size="md" />
          </button>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            {NAV_ITEMS.map(item => (
              <button
                key={item.view}
                onClick={() => setView(item.view)}
                className={`px-3 py-2 rounded-full text-[0.9rem] font-semibold transition-colors ${currentView === item.view ? 'text-white bg-white/10' : 'text-white/70 hover:text-white hover:bg-white/5'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {user ? (
              <>
                <button onClick={() => setView('dashboard')} className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-white hover:bg-white/10 transition-colors">
                  <User className="w-4 h-4" />
                  <span className="hidden md:inline">Dashboard</span>
                </button>
                <button onClick={() => setView('deposit')} className="hidden sm:inline-flex items-center px-5 py-2.5 rounded-full text-sm font-semibold bg-[#E3000F] text-white hover:bg-[#B5000B] transition-colors">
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
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-[#0C0C0D] border-t border-white/10">
          <div className="home-shell py-4 space-y-1">
            {NAV_ITEMS.map(item => (
              <button
                key={item.view}
                onClick={() => { setView(item.view); setMobileOpen(false); }}
                className={`w-full text-left px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${currentView === item.view ? 'text-white bg-white/10' : 'text-white/75 hover:text-white hover:bg-white/5'}`}
              >
                {item.label}
              </button>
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
        </div>
      )}
    </header>
  );
}
