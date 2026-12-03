import { useState } from 'react';
import { Menu, X, User } from 'lucide-react';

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
    <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <button onClick={() => setView('home')} className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#E61C3F] flex items-center justify-center">
              <span className="text-white font-black text-sm">AX</span>
            </div>
            <span className="text-xl font-black text-slate-900 uppercase tracking-tight hidden sm:block">AxiTrades</span>
          </button>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map(item => (
              <button
                key={item.view}
                onClick={() => setView(item.view)}
                className={`px-3 py-2 rounded-lg text-sm font-bold transition-colors ${currentView === item.view ? 'text-[#E61C3F] bg-red-50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <button onClick={() => setView('dashboard')} className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">
                  <User className="w-4 h-4" />
                  <span className="hidden md:inline">Dashboard</span>
                </button>
                <button onClick={() => setView('deposit')} className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-bold bg-[#E61C3F] text-white hover:bg-red-700 transition-colors">
                  Deposit
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setView('login')} className="hidden sm:flex px-3 py-2 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100 transition-colors">
                  Log In
                </button>
                <button onClick={openSignUp} className="hidden sm:flex px-4 py-2 rounded-lg text-sm font-bold bg-[#E61C3F] text-white hover:bg-red-700 transition-colors">
                  Open Account
                </button>
              </>
            )}

            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 shadow-lg">
          <div className="max-w-7xl mx-auto px-4 py-3 space-y-1">
            {NAV_ITEMS.map(item => (
              <button
                key={item.view}
                onClick={() => { setView(item.view); setMobileOpen(false); }}
                className={`w-full text-left px-4 py-3 rounded-xl text-sm font-bold transition-colors ${currentView === item.view ? 'text-[#E61C3F] bg-red-50' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {item.label}
              </button>
            ))}
            <div className="border-t border-slate-200 pt-3 mt-3 space-y-2">
              {user ? (
                <>
                  <button onClick={() => { setView('dashboard'); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100">Dashboard</button>
                  <button onClick={() => { setView('deposit'); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F]">Deposit</button>
                </>
              ) : (
                <>
                  <button onClick={() => { setView('login'); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100">Log In</button>
                  <button onClick={() => { openSignUp(); setMobileOpen(false); }} className="w-full text-left px-4 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F]">Open Account</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}