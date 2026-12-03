import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, AlertTriangle, Info, X } from 'lucide-react';
import { ViewType, DisplayCurrency, MarketQuote } from './types';
import { usePostgresData } from './hooks/usePostgresData';
import { useStripePayment } from './hooks/useStripePayment';
import { safeStorage } from './utils/storage';
import { ProductLanding } from './components/axi/ProductLanding';
import { isProductView, pathForView, viewFromPath } from './config/publicRoutes';
import { OpenAccountDialog } from './components/axi/OpenAccountDialog';
import { PageHero } from './components/axi/PageHero';
import { SettingsView } from './components/SettingsView';
import { NewsTicker } from './components/NewsTicker';
import { CommandMenu } from './components/CommandMenu';
import { QuickDepositModal } from './components/QuickDepositModal';
import { ReferAFriendModal } from './components/ReferAFriendModal';
import { VoiceNoteRecorderModal } from './components/VoiceNoteRecorderModal';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';
import { LoginView } from './components/LoginView';
import { AcademyView } from './components/AcademyView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ForgotPasswordModal } from './components/ForgotPasswordModal';
import { EmailActionPage } from './components/EmailActionPage';
import { InactivityTimerModal } from './components/InactivityTimerModal';
import { OnboardingTourModal } from './components/OnboardingTourModal';
import { HomeView } from './components/HomeView';
import { MarketsView } from './components/MarketsView';
import { PlatformsView } from './components/PlatformsView';
import { AccountsView } from './components/AccountsView';
import { ToolsView } from './components/ToolsView';
import { AboutView } from './components/AboutView';
import { AxiSelectView } from './components/AxiSelectView';
import { FundsView } from './components/FundsView';
import { BlogView } from './components/BlogView';
import { SupportView } from './components/SupportView';
import { LegalView } from './components/LegalView';
import { DashboardView } from './components/DashboardView';
import { PartnersView } from './components/PartnersView';
import { PromotionsView } from './components/PromotionsView';
import { ForexVpsView } from './components/ForexVpsView';
import { EconomicCalendar } from './components/EconomicCalendar';
import { WhatsAppChatButton } from './components/WhatsAppChatButton';
import { ASSET_METADATA } from './data';
import { liveMarketFeed } from './services/liveMarketFeed';
import { applyStoredLanguage, chooseLanguage } from './services/siteTranslator';
import { DepositPage } from './components/DepositPage';
import { ProfileSettings } from './components/ProfileSettings';
import { FundingHistory } from './components/FundingHistory';
import { MT4Session } from './components/MT4Session';
import { MT5Session } from './components/MT5Session';
import { WebTrade } from './components/WebTrade';

export default function App() {
  const shouldRenderEmailAction = window.location.pathname === '/reset-password' || window.location.pathname === '/verify-email';
  const [isCommandMenuOpen, setIsCommandMenuOpen] = useState(false);
  const [isQuickDepositOpen, setIsQuickDepositOpen] = useState(false);
  const [translationUnavailable, setTranslationUnavailable] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>('USD');
  const [currentView, setCurrentView] = useState<ViewType>('home');
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [signupCountry, setSignupCountry] = useState('');
  const [signUpStep, setSignUpStep] = useState<number>(1);
  const [showRiskNotice, setShowRiskNotice] = useState(true);
  const [isInactiveWarningOpen, setIsInactiveWarningOpen] = useState(false);
  const [inactivitySeconds, setInactivitySeconds] = useState(30);
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const {
    user, loading, balance, setBalance, liveBalance, setLiveBalance,
    kycStatus, openPositions, closedPositions, transactions,
    priceAlerts, paymentMethods, referralInvites, savedVoiceNotes,
    loginWithEmail, loginWithGoogle, loginWithFacebook, logout,
    addTransaction, updateTransactionStatus, addOpenPosition,
    removeOpenPosition, addClosedPosition, addPriceAlert, removePriceAlert,
    addPaymentMethod, removePaymentMethod, addReferralInvite,
    updateReferralInviteStatus, claimReferralBonus,
    handleSaveVoiceNote, handleDeleteVoiceNote, setTransactions,
    setClosedPositions, setPriceAlerts, setOpenPositions,
    setPaymentMethods, setReferralInvites, setSavedVoiceNotes,
  } = usePostgresData();

  const setView = (view: ViewType) => { setCurrentView(view); window.scrollTo(0, 0); };
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };
  const formatCurrency = (amount: number) => `$${amount.toLocaleString()}`;
  const convertFromUSD = (usdAmount: number) => usdAmount;
  const toggleDarkMode = () => setIsDarkMode(prev => !prev);
  const openSignUpWizard = () => { setAccountDialogOpen(true); };

  if (shouldRenderEmailAction) return <EmailActionPage />;

  const isWorkspace = ['login', 'markets', 'funds', 'dashboard', 'settings', 'admin', 'accounts', 'deposit', 'profile', 'funding_history', 'mt4', 'mt5', 'webtrade'].includes(currentView);

  return (
    <div className="min-h-screen w-full overflow-x-hidden transition-colors duration-700 ease-in-out site-theme flex flex-col font-sans selection:bg-brand-red selection:text-white">
      {currentView !== 'login' && currentView !== 'admin' && (
        <Header currentView={currentView} setView={setView} openSignUp={openSignUpWizard} tickerQuoteText="" user={user} login={loginWithGoogle} logout={logout} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} showToast={showToast} openQuickDeposit={() => setIsQuickDepositOpen(true)} openReferModal={() => {}} openVoiceModal={() => {}} displayCurrency="USD" setDisplayCurrency={() => {}} formatCurrency={formatCurrency} liveBalance={liveBalance} balance={balance} />
      )}

      <AnimatePresence mode="wait">
        <motion.main key={currentView} className={`flex-grow axi-design ${isWorkspace ? 'site-workspace' : 'site-public'}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
          {loading ? <p role="status" className="home-shell py-12">Loading...</p> : (
            <ViewErrorBoundary viewKey={currentView}>
              {currentView === 'login' && <LoginView setView={setView} login={() => {}} loginWithFacebook={() => {}} loginWithEmail={loginWithEmail} openSignUp={openSignUpWizard} openForgotPassword={() => {}} showToast={showToast} />}
              {currentView === 'home' && <HomeView quotes={quotes} setView={setView} openSignUp={openSignUpWizard} />}
              {currentView === 'deposit' && <DepositPage showToast={showToast} displayCurrency="USD" formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />}
              {currentView === 'profile' && <ProfileSettings showToast={showToast} setView={setView} user={user} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />}
              {currentView === 'funding_history' && <FundingHistory showToast={showToast} formatCurrency={formatCurrency} />}
              {currentView === 'settings' && <SettingsView user={user} showToast={showToast} setView={setView} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />}
              {currentView === 'funds' && <FundsView balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} showToast={showToast} transactions={transactions} setTransactions={setTransactions} addTransaction={addTransaction} updateTransactionStatus={updateTransactionStatus} setView={setView} displayCurrency="USD" setDisplayCurrency={() => {}} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />}
              {currentView === 'dashboard' && <DashboardView balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} showToast={showToast} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} closedPositions={closedPositions} transactions={transactions} user={user} quotes={quotes} setView={setView} openReferModal={() => {}} openVoiceModal={() => {}} openOnboardingTour={() => {}} displayCurrency="USD" setDisplayCurrency={() => {}} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />}
              {currentView === 'accounts' && <AccountsView showToast={showToast} openSignUp={openSignUpWizard} signUpStep={signUpStep} signupCountry={signupCountry} setSignUpStep={setSignUpStep} setView={setView} user={user} balance={balance} liveBalance={liveBalance} />}
              {currentView === 'markets' && <MarketsView quotes={quotes} setQuotes={setQuotes} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} showToast={showToast} balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} closedPositions={closedPositions} setClosedPositions={setClosedPositions} priceAlerts={priceAlerts} setPriceAlerts={setPriceAlerts} setView={setView} />}
              {currentView === 'platforms' && <PlatformsView onViewMarkets={() => { setView('markets'); window.scrollTo(0, 0); }} />}
              {currentView === 'tools' && <ToolsView quotes={quotes} showToast={showToast} />}
              {currentView === 'academy' && <AcademyView setView={setView} showToast={showToast} />}
              {currentView === 'partners' && <PartnersView setView={setView} showToast={showToast} openSignUp={openSignUpWizard} />}
              {currentView === 'promotions' && <PromotionsView setView={setView} showToast={showToast} openSignUp={openSignUpWizard} openQuickDeposit={() => setIsQuickDepositOpen(true)} />}
              {currentView === 'forex_vps' && <ForexVpsView setView={setView} showToast={showToast} openSignUp={openSignUpWizard} />}
              {currentView === 'economic_calendar' && <div className="site-editorial-page"><PageHero label="Market research" title="Economic calendar" description="Browse scheduled economic releases and market events." /><div className="home-shell py-10 md:py-16"><EconomicCalendar setView={setView} showToast={showToast} standalone={true} /></div></div>}
              {currentView === 'about' && <AboutView showToast={showToast} />}
              {currentView === 'select' && <AxiSelectView showToast={showToast} setView={setView} openSignUp={openSignUpWizard} />}
              {currentView === 'blog' && <BlogView showToast={showToast} />}
              {currentView === 'support' && <SupportView showToast={showToast} openVoiceModal={() => {}} />}
              {currentView === 'legal' && <LegalView showToast={showToast} />}
              {currentView === 'admin' && <AdminDashboardView setView={setView} showToast={showToast} transactions={transactions} updateTransactionStatus={updateTransactionStatus} liveBalance={liveBalance} setLiveBalance={setLiveBalance} formatCurrency={formatCurrency} displayCurrency="USD" setDisplayCurrency={() => {}} />}
              {currentView === 'mt4' && <MT4Session showToast={showToast} setView={setView} />}
              {currentView === 'mt5' && <MT5Session showToast={showToast} setView={setView} />}
              {currentView === 'webtrade' && <WebTrade showToast={showToast} setView={setView} />}
            </ViewErrorBoundary>
          )}
        </motion.main>
      </AnimatePresence>

      {currentView !== 'login' && currentView !== 'admin' && (
        <Footer setView={setView} openSignUp={openSignUpWizard} showCallout={true} />
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-sm w-full bg-white border border-slate-200 shadow-2xl rounded-2xl p-4 flex items-start gap-3 border-l-4 border-l-[#E61C3F]">
          <div className="flex-grow flex flex-col gap-1">
            <span className="text-[10px] uppercase font-bold text-[#E61C3F] tracking-wider">AxiTrades System</span>
            <p className="text-xs text-slate-700 font-bold leading-relaxed">{toast.message}</p>
          </div>
          <button onClick={() => setToast(null)} className="p-1 text-slate-400 hover:text-slate-700 rounded transition">✕</button>
        </div>
      )}
    </div>
  );
}