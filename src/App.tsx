import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Header from './components/Header';
import Footer from './components/Footer';
import HomeView from './components/HomeView';
import DepositPage from './components/DepositPage';
import ProfileSettings from './components/ProfileSettings';
import FundingHistory from './components/FundingHistory';
import MT4Session from './components/MT4Session';
import MT5Session from './components/MT5Session';
import WebTrade from './components/WebTrade';
import LoginView from './components/LoginView';
import LoginGate from './components/LoginGate';
import AdminDashboardView from './components/AdminDashboardView';
import TradingAssets from './components/TradingAssets';
import MarketsView from './components/MarketsView';
import PlatformsView from './components/PlatformsView';
import AccountsView from './components/AccountsView';
import FundsView from './components/FundsView';
import ToolsView from './components/ToolsView';
import AcademyView from './components/AcademyView';
import PartnersView from './components/PartnersView';
import SupportView from './components/SupportView';
import BlogView from './components/BlogView';
import AboutView from './components/AboutView';
import LegalView from './components/LegalView';
import AxiSelectView from './components/AxiSelectView';
import PromotionsView from './components/PromotionsView';
import ForexVpsView from './components/ForexVpsView';
import EconomicCalendar from './components/EconomicCalendar';
import SettingsView from './components/SettingsView';
import DashboardView from './components/DashboardView';
import ProductLanding from './components/axi/ProductLanding';
import OpenAccountDialog from './components/axi/OpenAccountDialog';
import ForgotPasswordModal from './components/ForgotPasswordModal';
import WhatsAppChatButton from './components/WhatsAppChatButton';
import CommandMenu from './components/CommandMenu';
import EmailActionPage from './components/EmailActionPage';
import CopyTradingView from './components/CopyTradingView';
import FeesView from './components/FeesView';
import GettingStartedView from './components/GettingStartedView';
import { usePostgresData } from './hooks/usePostgresData';
import { liveMarketFeed } from './services/liveMarketFeed';
import { DEFAULT_MARKET_QUOTES } from './data';
import { viewFromPath, pathForView, type ProductView } from './config/publicRoutes';
import type { ViewType, MarketQuote, DisplayCurrency } from './types';

const RISK_NOTICE = 'Over-the-counter derivatives are leveraged products that carry a high level of risk to your capital. Trading is not suitable for everyone and may result in you losing substantially more than your initial investment. You do not own, or have any rights to, the underlying assets. You should only trade with money you can afford to lose.';

const FX_RATES: Record<DisplayCurrency, number> = { USD: 1, EUR: 0.92, GBP: 0.79 };

function App() {
  const [activeTab, setActiveTab] = useState<string>(() => viewFromPath(window.location.pathname));
  const [adminAccess, setAdminAccess] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('admin') === 'true' || viewFromPath(window.location.pathname) === 'admin';
  });

  const {
    user, balance, setBalance, liveBalance, setLiveBalance,
    openPositions, setOpenPositions, addOpenPosition,
    closedPositions, setClosedPositions,
    transactions, setTransactions, addTransaction, updateTransactionStatus,
    priceAlerts, setPriceAlerts,
    loginWithEmail,
    loginWithSocial,
    logout,
  } = usePostgresData();

  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>(DEFAULT_MARKET_QUOTES);
  useEffect(() => {
    liveMarketFeed.init(DEFAULT_MARKET_QUOTES);
    return liveMarketFeed.subscribe(next => setQuotes(next));
  }, []);

  const [displayCurrency, setDisplayCurrencyState] = useState<DisplayCurrency>(() => {
    try {
      const stored = localStorage.getItem('axi_display_currency');
      if (stored === 'USD' || stored === 'EUR' || stored === 'GBP') return stored;
    } catch { /* ignore */ }
    return 'USD';
  });
  const setDisplayCurrency = useCallback((currency: DisplayCurrency) => {
    setDisplayCurrencyState(currency);
    try { localStorage.setItem('axi_display_currency', currency); } catch { /* ignore */ }
  }, []);
  const convertFromUSD = useCallback(
    (amount: number, target?: DisplayCurrency) => amount * (FX_RATES[target ?? displayCurrency] ?? 1),
    [displayCurrency],
  );
  const formatCurrency = useCallback(
    (amount: number, override?: DisplayCurrency) => {
      const currency = override ?? displayCurrency;
      try {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(convertFromUSD(amount, currency));
      } catch {
        return `${currency} ${convertFromUSD(amount, currency).toFixed(2)}`;
      }
    },
    [convertFromUSD, displayCurrency],
  );

  type ToastItem = { id: number; msg: string; type: 'success' | 'error' | 'info' };
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);
  const [commandOpen, setCommandOpen] = useState(false);
  const [emailAction, setEmailAction] = useState(
    () => window.location.pathname === '/verify-email' || window.location.pathname === '/reset-password'
  );

  const [signupOpen, setSignupOpen] = useState(false);
  const [signUpStep, setSignUpStep] = useState(1);
  const [signupCountry, setSignupCountry] = useState<string | undefined>(undefined);
  const [forgotOpen, setForgotOpen] = useState(false);

  const openSignUp = useCallback(() => setSignupOpen(true), []);

  const setView = useCallback((view: string) => {
    setActiveTab(view);
    const path = pathForView(view as ViewType);
    if (path && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onCommandKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(open => !open);
      }
    };
    window.addEventListener('keydown', onCommandKey);
    return () => window.removeEventListener('keydown', onCommandKey);
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      setActiveTab(viewFromPath(window.location.pathname));
      setEmailAction(window.location.pathname === '/verify-email' || window.location.pathname === '/reset-password');
    };
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  const showToast = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = ++toastSeq.current;
    setToasts(prev => [...prev.slice(-3), { id, msg, type }]);
    window.setTimeout(() => setToasts(prev => prev.filter(toast => toast.id !== id)), 4200);
  }, []);

  const isAdmin = activeTab === 'admin';
  const productView = activeTab === 'cfds' || activeTab === 'perpetuals' || activeTab === 'spot'
    ? (activeTab as ProductView)
    : undefined;

  const accountSeed = (user?.id || '').replace(/\D/g, '').slice(-7) || '0000001';

  // Account/money surfaces require an authenticated session — logged-out
  // visitors never see balances, deposits or the trading workspace.
  const PROTECTED_VIEWS = new Set(['dashboard', 'deposit', 'quick_deposit', 'funds', 'settings', 'profile', 'funding_history']);

  const renderView = () => {
    if (PROTECTED_VIEWS.has(activeTab) && !user) {
      return <LoginGate view={activeTab} setView={setView} openSignUp={openSignUp} />;
    }
    switch (activeTab) {
      case 'markets':
      case 'trading':
        return <MarketsView quotes={quotes} setQuotes={setQuotes} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} showToast={showToast} balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} closedPositions={closedPositions} setClosedPositions={setClosedPositions} priceAlerts={priceAlerts} setPriceAlerts={setPriceAlerts} setView={setView} user={user} />;
      case 'platforms':
        return <PlatformsView onViewMarkets={() => setView('markets')} setView={setView} />;
      case 'accounts':
        return <AccountsView showToast={showToast} openSignUp={openSignUp} signUpStep={signUpStep} setSignUpStep={setSignUpStep} signupCountry={signupCountry} setView={setView} user={user} balance={balance} liveBalance={liveBalance} />;
      case 'funds':
        return <FundsView balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} showToast={showToast} transactions={transactions} setTransactions={setTransactions} addTransaction={addTransaction} updateTransactionStatus={updateTransactionStatus} setView={setView} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />;
      case 'tools':
        return <ToolsView quotes={quotes} showToast={showToast} setView={setView} />;
      case 'academy':
        return <AcademyView setView={setView} showToast={showToast} />;
      case 'partners':
        return <PartnersView setView={setView} showToast={showToast} openSignUp={openSignUp} />;
      case 'support':
        return <SupportView showToast={showToast} />;
      case 'blog':
        return <BlogView showToast={showToast} />;
      case 'about':
        return <AboutView showToast={showToast} />;
      case 'legal':
        return <LegalView showToast={showToast} />;
      case 'select':
        return <AxiSelectView setView={setView} openSignUp={openSignUp} showToast={showToast} />;
      case 'copy_trading':
        return <CopyTradingView setView={setView} />;
      case 'fees':
        return <FeesView setView={setView} />;
      case 'getting_started':
        return <GettingStartedView setView={setView} openSignUp={openSignUp} />;
      case 'promotions':
        return <PromotionsView setView={setView} showToast={showToast} openSignUp={openSignUp} openQuickDeposit={() => setView('deposit')} />;
      case 'forex_vps':
        return <ForexVpsView setView={setView} showToast={showToast} openSignUp={openSignUp} />;
      case 'economic_calendar':
        return <EconomicCalendar setView={setView} showToast={showToast} standalone />;
      case 'settings':
        return <SettingsView user={user} showToast={showToast} setView={setView} />;
      case 'dashboard':
        return <DashboardView balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} showToast={showToast} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} closedPositions={closedPositions} transactions={transactions} user={user} quotes={quotes} setView={setView} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />;
      case 'login':
        return <LoginView setView={setView} showToast={showToast} openSignUp={openSignUp} openForgotPassword={() => setForgotOpen(true)} loginWithEmail={loginWithEmail} loginWithSocial={loginWithSocial} />;
      case 'deposit':
      case 'quick_deposit':
        return <DepositPage showToast={showToast} displayCurrency={displayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} user={user} balance={balance} liveBalance={liveBalance} addTransaction={addTransaction} setView={setView} />;
      case 'profile':
        return <ProfileSettings showToast={showToast} setView={setView} user={user} logout={logout} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} />;
      case 'funding_history':
      case 'history':
        return <FundingHistory showToast={showToast} formatCurrency={formatCurrency} transactions={transactions} account={accountSeed} />;
      case 'mt4':
        return <MT4Session showToast={showToast} setView={setView} />;
      case 'mt5':
        return <MT5Session showToast={showToast} setView={setView} />;
      case 'webtrade':
        return <WebTrade showToast={showToast} setView={setView} />;
      case 'assets':
        return <TradingAssets showToast={showToast} />;
      case 'admin':
        return adminAccess
          ? <AdminDashboardView setView={setView} showToast={showToast} transactions={transactions} updateTransactionStatus={updateTransactionStatus} />
          : <HomeView quotes={quotes} setView={setView} openSignUp={openSignUp} />;
      default:
        if (productView) {
          return <ProductLanding product={productView as ProductView} quotes={quotes} setView={setView} openSignUp={openSignUp} />;
        }
        return <HomeView quotes={quotes} setView={setView} openSignUp={openSignUp} />;
    }
  };

  if (emailAction) return <EmailActionPage />;

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {!isAdmin && (
        <div className="site-risk-strip" role="note">
          <div className="home-shell">{RISK_NOTICE}</div>
        </div>
      )}
      {!isAdmin && (
        <Header currentView={activeTab} setView={setView} openSignUp={openSignUp} user={user} openCommand={() => setCommandOpen(true)} />
      )}

      <main className="flex-grow">
        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {renderView()}
          </motion.div>
        </AnimatePresence>
      </main>

      {!isAdmin && (
        <Footer setView={setView} openSignUp={openSignUp} showCallout={true} />
      )}
      {!isAdmin && <WhatsAppChatButton />}

      {signupOpen && (
        <OpenAccountDialog
          onClose={() => setSignupOpen(false)}
          onContinue={country => {
            setSignupCountry(country);
            setSignUpStep(1);
            setSignupOpen(false);
            setView('accounts');
          }}
          onLogin={() => { setSignupOpen(false); setView('login'); }}
        />
      )}
      <ForgotPasswordModal
        isOpen={forgotOpen}
        onClose={() => setForgotOpen(false)}
        showToast={showToast}
        onSuccessLogin={() => { setForgotOpen(false); setView('dashboard'); }}
      />

      <CommandMenu isOpen={commandOpen} setIsOpen={setCommandOpen} setView={setView} />

      <div className="axi-toasts" role="status" aria-live="polite">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className={`axi-toast axi-toast-${toast.type}`}
            >
              <span className="axi-toast-dot" aria-hidden="true" />
              <span className="axi-toast-message">{toast.msg}</span>
              <button type="button" aria-label="Dismiss notification" onClick={() => setToasts(prev => prev.filter(item => item.id !== toast.id))}>×</button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default App;
