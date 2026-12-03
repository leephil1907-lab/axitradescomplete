import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { CheckCircle, AlertTriangle, Info, Sparkles, X } from 'lucide-react';
import { ViewType, DisplayCurrency, MarketQuote, TradeOrder, ClosedPosition, PriceAlert, ReferralInvite } from './types';
import { useFirebaseData } from './hooks/useFirebaseData';
import { useStripePayment } from './hooks/useStripePayment';
import { safeStorage } from './utils/storage';
import { authHeaders } from './utils/authHeaders';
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

export default function App() {
  const shouldRenderEmailAction = window.location.pathname === '/reset-password' || window.location.pathname === '/verify-email';
  const [isCommandMenuOpen, setIsCommandMenuOpen] = useState(false);
  const [isQuickDepositOpen, setIsQuickDepositOpen] = useState(false);
  const [translationUnavailable, setTranslationUnavailable] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>('USD');
  const [currentView, setCurrentView] = useState<ViewType>('home');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [balance, setBalance] = useState<number>(0);
  const [liveBalance, setLiveBalance] = useState<number>(0);
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [signupCountry, setSignupCountry] = useState('');
  const [signUpStep, setSignUpStep] = useState<number>(1);
  const [showRiskNotice, setShowRiskNotice] = useState(true);
  const [isInactiveWarningOpen, setIsInactiveWarningOpen] = useState(false);
  const [inactivitySeconds, setInactivitySeconds] = useState(30);

  const setView = useCallback((view: ViewType) => {
    setCurrentView(view);
    window.scrollTo(0, 0);
  }, []);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const formatCurrency = useCallback((amount: number) => {
    return `$${amount.toLocaleString()}`;
  }, []);

  const convertFromUSD = useCallback((usdAmount: number) => usdAmount, []);

  const toggleDarkMode = useCallback(() => {
    setIsDarkMode(prev => !prev);
  }, []);

  const openSignUpWizard = useCallback(() => {
    setAccountDialogOpen(true);
  }, []);

  if (shouldRenderEmailAction) return <EmailActionPage />;

  const isWorkspace = ['login', 'markets', 'funds', 'dashboard', 'settings', 'admin', 'accounts', 'deposit', 'profile', 'funding_history'].includes(currentView);
  const customerOnly = currentView === 'dashboard' || currentView === 'settings' || currentView === 'funds' || currentView === 'deposit' || currentView === 'profile' || currentView === 'funding_history';

  return (
    <div className="min-h-screen w-full overflow-x-hidden transition-colors duration-700 ease-in-out site-theme flex flex-col font-sans selection:bg-brand-red selection:text-white">
      {currentView !== 'login' && currentView !== 'admin' && (
        <Header
          currentView={currentView}
          setView={setView}
          openSignUp={openSignUpWizard}
          tickerQuoteText=""
          user={user}
          login={() => {}}
          logout={() => { setUser(null); setView('home'); }}
          isDarkMode={isDarkMode}
          toggleDarkMode={toggleDarkMode}
          showToast={showToast}
          openQuickDeposit={() => {}}
          openReferModal={() => {}}
          openVoiceModal={() => {}}
          displayCurrency={displayCurrency}
          setDisplayCurrency={() => {}}
          formatCurrency={formatCurrency}
          liveBalance={liveBalance}
          balance={balance}
        />
      )}

      <AnimatePresence mode="wait">
        <motion.main
          key={currentView}
          className={`flex-grow axi-design ${isWorkspace ? 'site-workspace' : 'site-public'}`}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        >
          {customerOnly && (loading || !user) ? (
            <p role="status" className="home-shell py-12">Checking your session…</p>
          ) : (
            <ViewErrorBoundary viewKey={currentView}>
              {currentView === 'login' && (
                <LoginView
                  setView={setView}
                  login={() => {}}
                  loginWithFacebook={() => {}}
                  loginWithEmail={() => {}}
                  openSignUp={openSignUpWizard}
                  openForgotPassword={() => {}}
                  showToast={showToast}
                />
              )}

              {currentView === 'home' && (
                <HomeView quotes={quotes} setView={setView} openSignUp={openSignUpWizard} />
              )}

              {currentView === 'deposit' && (
                <DepositPage
                  showToast={showToast}
                  displayCurrency={displayCurrency}
                  formatCurrency={formatCurrency}
                  convertFromUSD={convertFromUSD}
                />
              )}

              {currentView === 'profile' && (
                <ProfileSettings
                  showToast={showToast}
                  setView={setView}
                  user={user}
                  isDarkMode={isDarkMode}
                  toggleDarkMode={toggleDarkMode}
                />
              )}

              {currentView === 'funding_history' && (
                <FundingHistory
                  showToast={showToast}
                  formatCurrency={formatCurrency}
                />
              )}

              {currentView === 'settings' && (
                <SettingsView user={user} showToast={showToast} setView={setView} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />
              )}

              {currentView === 'funds' && (
                <FundsView
                  balance={balance}
                  setBalance={setBalance}
                  liveBalance={liveBalance}
                  setLiveBalance={setLiveBalance}
                  showToast={showToast}
                  transactions={[]}
                  setTransactions={() => {}}
                  addTransaction={() => {}}
                  updateTransactionStatus={() => {}}
                  setView={setView}
                  displayCurrency={displayCurrency}
                  setDisplayCurrency={() => {}}
                  formatCurrency={formatCurrency}
                  convertFromUSD={convertFromUSD}
                />
              )}

              {currentView === 'dashboard' && (
                <DashboardView
                  balance={balance}
                  setBalance={setBalance}
                  liveBalance={liveBalance}
                  setLiveBalance={setLiveBalance}
                  showToast={showToast}
                  openPositions={[]}
                  setOpenPositions={() => {}}
                  addOpenPosition={() => {}}
                  closedPositions={[]}
                  transactions={[]}
                  user={user}
                  quotes={quotes}
                  setView={setView}
                  openReferModal={() => {}}
                  openVoiceModal={() => {}}
                  openOnboardingTour={() => {}}
                  displayCurrency={displayCurrency}
                  setDisplayCurrency={() => {}}
                  formatCurrency={formatCurrency}
                  convertFromUSD={convertFromUSD}
                />
              )}

              {currentView === 'accounts' && (
                <AccountsView
                  showToast={showToast}
                  openSignUp={openSignUpWizard}
                  signUpStep={signUpStep}
                  signupCountry={signupCountry}
                  setSignUpStep={setSignUpStep}
                  setView={setView}
                  user={user}
                  balance={balance}
                  liveBalance={liveBalance}
                />
              )}

              {currentView === 'markets' && (
                <MarketsView
                  quotes={quotes}
                  setQuotes={setQuotes}
                  openPositions={[]}
                  setOpenPositions={() => {}}
                  addOpenPosition={() => {}}
                  showToast={showToast}
                  balance={balance}
                  setBalance={setBalance}
                  liveBalance={liveBalance}
                  setLiveBalance={setLiveBalance}
                  closedPositions={[]}
                  setClosedPositions={() => {}}
                  priceAlerts={[]}
                  setPriceAlerts={() => {}}
                  setView={setView}
                />
              )}

              {currentView === 'platforms' && (
                <PlatformsView onViewMarkets={() => { setView('markets'); window.scrollTo(0, 0); }} />
              )}

              {currentView === 'tools' && <ToolsView quotes={quotes} showToast={showToast} />}
              {currentView === 'academy' && <AcademyView setView={setView} showToast={showToast} />}
              {currentView === 'partners' && <PartnersView setView={setView} showToast={showToast} openSignUp={openSignUpWizard} />}
              {currentView === 'promotions' && <PromotionsView setView={setView} showToast={showToast} openSignUp={openSignUpWizard} openQuickDeposit={() => {}} />}
              {currentView === 'forex_vps' && <ForexVpsView setView={setView} showToast={showToast} openSignUp={openSignUpWizard} />}
              {currentView === 'economic_calendar' && (
                <div className="site-editorial-page">
                  <PageHero label="Market research" title="Economic calendar" description="Browse scheduled economic releases and market events." />
                  <div className="home-shell py-10 md:py-16">
                    <EconomicCalendar setView={setView} showToast={showToast} standalone={true} />
                  </div>
                </div>
              )}
              {currentView === 'about' && <AboutView showToast={showToast} />}
              {currentView === 'select' && <AxiSelectView showToast={showToast} setView={setView} openSignUp={openSignUpWizard} />}
              {currentView === 'blog' && <BlogView showToast={showToast} />}
              {currentView === 'support' && <SupportView showToast={showToast} openVoiceModal={() => {}} />}
              {currentView === 'legal' && <LegalView showToast={showToast} />}
              {currentView === 'admin' && <AdminDashboardView setView={setView} showToast={showToast} transactions={[]} updateTransactionStatus={() => {}} liveBalance={liveBalance} setLiveBalance={setLiveBalance} formatCurrency={formatCurrency} displayCurrency={displayCurrency} setDisplayCurrency={() => {}} />}
            </ViewErrorBoundary>
          )}
        </motion.main>
      </AnimatePresence>

      {currentView !== 'login' && currentView !== 'admin' && (
        <Footer setView={setView} openSignUp={openSignUpWizard} showCallout={true} />
      )}
    </div>
  );
}