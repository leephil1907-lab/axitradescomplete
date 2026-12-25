import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import Header from './components/Header';
import LivePriceTicker from './components/LivePriceTicker';
import Footer from './components/Footer';
import HomeView from './components/HomeView';
import ProfileSettings from './components/ProfileSettings';
import FundingHistory from './components/FundingHistory';
import MT4Session from './components/MT4Session';
import MT5Session from './components/MT5Session';
import TradingBotView from './components/TradingBotView';

import FundingPage from './components/FundingPage';
import LoginView from './components/LoginView';
import LoginGate from './components/LoginGate';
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
import { MarketCategoryPage, MarketInstrumentPage, MarketDirectory } from './components/axi/MarketPages';
import InsightArticle from './components/axi/InsightArticle';
import PlatformPage, { DemoAccountPage } from './components/axi/sections/PlatformPage';
import McpPage from './components/axi/sections/McpPage';
import { GlossaryPage, WebinarsPage, EbooksPage, SimulatorPage, HolidaysPage, DividendsPage, RolloversPage } from './components/axi/sections/LearningPages';
import { CareersPage, CsrPage, ContactPage, FundingRegionPage, IslamicAccountPage, SponsorshipPage } from './components/axi/sections/CompanyPages';
import LivePricePage from './components/axi/sections/LivePricePages';
import { sectionFromPath } from './config/sectionRoutes';
import OpenAccountDialog from './components/axi/OpenAccountDialog';
import ForgotPasswordModal from './components/ForgotPasswordModal';
import FloatingLiveSupportWidget from './components/FloatingLiveSupportWidget';
import CommandMenu from './components/CommandMenu';
import EmailActionPage from './components/EmailActionPage';
import CopyTradingView from './components/CopyTradingView';
import FeesView from './components/FeesView';
import GettingStartedView from './components/GettingStartedView';
import { usePostgresData } from './hooks/usePostgresData';
import { useScrollReveal } from './hooks/useScrollReveal';
import { buildMarketQuoteSeed, liveMarketFeed } from './services/liveMarketFeed';
import { CANONICAL_INSTRUMENTS, DEFAULT_MARKET_QUOTES } from './data';
import { viewFromPath, pathForView, isKnownPath, marketFromPath, insightFromPath, type ProductView } from './config/publicRoutes';
import type { ViewType, MarketQuote, DisplayCurrency } from './types';
import { useLanguage } from './i18n/LanguageContext';

const RISK_NOTICE = 'Over-the-counter derivatives are leveraged products that carry a high level of risk to your capital. Trading is not suitable for everyone and may result in you losing substantially more than your initial investment. You do not own, or have any rights to, the underlying assets. You should only trade with money you can afford to lose.';

const FX_RATES: Record<DisplayCurrency, number> = { USD: 1, EUR: 0.92, GBP: 0.79 };

/**
 * Which nav tab a section detail page belongs to. Used to keep the header
 * highlight correct when a deep link lands directly on a section URL.
 */
function sectionTabFor(kind: string): string {
  if (kind === 'platform') return 'platforms';
  if (kind === 'demo' || kind === 'account') return 'accounts';
  if (kind === 'live') return 'markets';
  if (kind === 'academy') return 'academy';
  if (kind === 'tool') return 'tools';
  if (kind === 'funding') return 'funds';
  return 'about';
}

/**
 * Shown for a URL this app does not serve. Previously an unknown path fell
 * through to viewFromPath's 'home' default and rendered the homepage with a 200
 * at any URL — so /terms, /faq, /register and /kyc all "loaded" the homepage.
 */
function UnknownRoute({ path }: { path: string }) {
  return <main className="min-h-[60vh] bg-white">
    <div className="home-shell py-20">
      <p className="home-kicker">/// 404</p>
      <h1 className="mt-3 text-3xl font-semibold text-slate-900">This page does not exist</h1>
      <p className="mt-3 max-w-xl text-sm text-slate-600">
        <code className="rounded bg-slate-100 px-1.5 py-0.5">{path}</code> is not a page on this site. Nothing was loaded in its place.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <a href="/" className="home-button home-button-primary">Back to home</a>
        <a href="/markets" className="home-button reference-outline">View markets</a>
        <a href="/support" className="home-button reference-outline">Contact support</a>
      </div>
    </div>
  </main>;
}

/**
 * Theme.
 *
 * The components already carry ~478 `dark:` variants and index.css declares the
 * dark custom variant, but nothing ever put `dark` on <html>, so the switch in
 * Profile did nothing at all. Buying the state here -- persisted, applied to the
 * document element, and defaulting to the OS preference until the user chooses --
 * is all that was missing.
 */
function useTheme() {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('axi_theme');
      if (stored === 'dark') return true;
      if (stored === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch { return false; }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDarkMode);
    // Lets the browser chrome (form controls, scrollbars) follow the theme too.
    root.style.colorScheme = isDarkMode ? 'dark' : 'light';
    try { localStorage.setItem('axi_theme', isDarkMode ? 'dark' : 'light'); } catch { /* private mode */ }
  }, [isDarkMode]);

  const toggleDarkMode = useCallback(() => setIsDarkMode(v => !v), []);
  return { isDarkMode, toggleDarkMode };
}

function App() {
  const { setTranslationScope } = useLanguage();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const [unknownPath, setUnknownPath] = useState<string | null>(() => (isKnownPath(window.location.pathname) ? null : window.location.pathname));
  const [activeTab, setActiveTab] = useState<string>(() => viewFromPath(window.location.pathname));
  /*
   * Market detail pages (/markets/forex, /markets/forex/eurusd) are not entries
   * in ViewType — there are 113 of them, generated from the quote table. The
   * parsed path lives in state so popstate and in-app navigation stay in sync.
   */
  const [marketPath, setMarketPath] = useState<{ category: 'forex' | 'crypto' | 'commodities' | 'indices' | 'shares'; symbol?: string } | null>(
    () => marketFromPath(window.location.pathname) ?? null
  );
  /* /insights/<slug> and /insights/category/<cat> — articles used to live in a
     modal with no URL. Same state pattern as marketPath. */
  const [insightPathState, setInsightPathState] = useState<{ slug?: string; category?: string } | null>(
    () => insightFromPath(window.location.pathname) ?? null
  );
  /* Section detail pages — platform, academy, tools, company, funding region,
     live prices and the two standalone pages. */
  const [sectionState, setSectionState] = useState<ReturnType<typeof sectionFromPath> | null>(
    () => sectionFromPath(window.location.pathname) ?? null
  );
  const {
    user, balance, setBalance, liveBalance, setLiveBalance,
    demoBalance, resetDemoAccount, sessionChecked, sessionUnavailable,
    openPositions, setOpenPositions, addOpenPosition,
    closedPositions, setClosedPositions,
    transactions, setTransactions, addTransaction, updateTransactionStatus,
    priceAlerts, setPriceAlerts,
    loginWithEmail,
    loginWithSocial,
    logout,
  } = usePostgresData();

  // Public DOM translation is opt-in only for a confirmed signed-out session.
  // Loading and failed/unknown session checks remain private and fail closed.
  useEffect(() => {
    const scope = !sessionChecked || sessionUnavailable || user ? 'private' : 'public';
    document.documentElement.dataset.axiTranslationScope = scope;
    setTranslationScope(scope);
  }, [user, sessionChecked, sessionUnavailable, setTranslationScope]);

  /*
   * The risk notice is a bottom-fixed black bar on the reference, dismissible
   * with a ✕. It used to be a beige strip at the very top of the page, which
   * pushed the header down and read as part of the chrome.
   */
  const [riskNoticeOpen, setRiskNoticeOpen] = useState(true);
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>(() => buildMarketQuoteSeed(DEFAULT_MARKET_QUOTES, CANONICAL_INSTRUMENTS));
  const [marketEntrySymbol, setMarketEntrySymbol] = useState('BTCUSD');
  /* One observer drives every scroll reveal and pointer-depth effect. */
  useScrollReveal();

  useEffect(() => {
    liveMarketFeed.init(DEFAULT_MARKET_QUOTES, CANONICAL_INSTRUMENTS);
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

  const setView = useCallback((view: string) => {
    setUnknownPath(null);
    setMarketPath(null);
    setInsightPathState(null);
    setSectionState(null);
    setActiveTab(view);
    const path = pathForView(view as ViewType);
    if (path && window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    window.scrollTo(0, 0);
  }, []);

  /** Navigate to a market detail URL (/markets/<category>[/<symbol>]). */
  const navigateMarket = useCallback((path: string) => {
    setUnknownPath(null);
    setInsightPathState(null);
    setSectionState(null);
    setMarketPath(marketFromPath(path) ?? null);
    window.history.pushState({}, '', path);
    window.scrollTo(0, 0);
  }, []);

  /** Navigate to a section detail URL (platform, academy, tools, company, funding region, live prices). */
  const navigateSection = useCallback((path: string) => {
    setUnknownPath(null);
    setMarketPath(null);
    setInsightPathState(null);
    const parsed = sectionFromPath(path) ?? null;
    setSectionState(parsed);
    setActiveTab(parsed ? sectionTabFor(parsed.kind) : viewFromPath(path));
    window.history.pushState({}, '', path);
    window.scrollTo(0, 0);
  }, []);

  /** Navigate to an insight URL (/insights/<slug> or /insights/category/<cat>). */
  const navigateInsight = useCallback((path: string) => {
    setUnknownPath(null);
    setMarketPath(null);
    setSectionState(null);
    const parsed = insightFromPath(path) ?? null;
    setInsightPathState(parsed);
    setActiveTab(parsed ? 'blog' : viewFromPath(path));
    window.history.pushState({}, '', path);
    window.scrollTo(0, 0);
  }, []);

  /*
   * A signed-in customer has no reason to be on /login. The render guard swaps
   * the screen, but the address bar and every "Log in" deep link would still say
   * otherwise, so correct the URL as well.
   */
  useEffect(() => {
    if (!user) return;
    if (activeTab === 'login') {
      setActiveTab('dashboard');
      if (window.location.pathname !== '/dashboard') window.history.replaceState({}, '', '/dashboard');
    }
  }, [user, activeTab]);

  /*
   * "Open Account" is an acquisition CTA and must not exist inside a session.
   *
   * The real fix is that every button carrying it is now not rendered for a
   * signed-in customer (see `signedIn` in the views below). This guard is the
   * belt-and-braces: anything that still reaches here -- a keyboard shortcut, a
   * deep link, a component we add later and forget about -- does nothing rather
   * than opening a sign-up wizard on someone who already has an account.
   */
  const openSignUp = useCallback(() => {
    if (user) return;
    setSignupOpen(true);
  }, [user]);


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
      const path = window.location.pathname;
      setUnknownPath(isKnownPath(path) ? null : path);
      setMarketPath(marketFromPath(path) ?? null);
      setInsightPathState(insightFromPath(path) ?? null);
      setSectionState(sectionFromPath(path) ?? null);
      setActiveTab(viewFromPath(path));
      setEmailAction(path === '/verify-email' || path === '/reset-password');
    };
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  const showToast = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = ++toastSeq.current;
    setToasts(prev => [...prev.slice(-3), { id, msg, type }]);
    window.setTimeout(() => setToasts(prev => prev.filter(toast => toast.id !== id)), 4200);
  }, []);

  // Per-page document titles — the reference site gives every page its own
  // title for search and sharing; a single SPA title would flatten them all.
  useEffect(() => {
    const prettify = (s: string) => s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const viewTitles: Partial<Record<ViewType, string>> = {
      markets: 'Markets & Live Prices | AxiTrades',
      trading: 'Trading Terminal | AxiTrades',
      webtrade: 'Trading Terminal | AxiTrades',
      dashboard: 'Trading Terminal | AxiTrades',
      platforms: 'Trading Platforms — MT4, MT5 & WebTrader | AxiTrades',
      accounts: 'Account Types | AxiTrades',
      mt4: 'MetaTrader 4 (MT4) | AxiTrades',
      mt5: 'MetaTrader 5 (MT5) | AxiTrades',
      bot: 'AI Trader & Trading Bot | AxiTrades',
      select: 'Axi Select Funded Trader Program | AxiTrades',
      copy_trading: 'Copy Trading | AxiTrades',
      fees: 'Trading Fees & Spreads | AxiTrades',
      tools: 'Trading Tools & Calculators | AxiTrades',
      academy: 'Axi Academy | AxiTrades',
      blog: 'Insights & Market Analysis | AxiTrades',
      about: 'About Axi | AxiTrades',
      legal: 'Legal & Policies | AxiTrades',
      support: 'Support & Help Centre | AxiTrades',
      partners: 'Partner & IB Program | AxiTrades',
      promotions: 'Promotions | AxiTrades',
      funds: 'Funds — Deposits & Withdrawals | AxiTrades',
      deposit: 'Deposit Funds | AxiTrades',
      quick_deposit: 'Deposit Funds | AxiTrades',
      funding_history: 'Transaction History | AxiTrades',
      login: 'Log in | AxiTrades',
      assets: 'Market Explorer | AxiTrades',
      cfds: 'Trade CFDs | AxiTrades',
      perpetuals: 'Perpetual Futures — 24/7, No Expiry | AxiTrades',
      spot: 'Spot Crypto | AxiTrades',
      economic_calendar: 'Economic Calendar | AxiTrades',
      getting_started: 'Getting Started | AxiTrades',
      forex_vps: 'Forex VPS Hosting | AxiTrades',
      settings: 'Settings | AxiTrades',
      profile: 'Your Profile | AxiTrades',
    };
    let title = 'Axi | Trade Your Edge | Global Online CFD & Forex Broker';
    if (insightPathState?.slug) title = `${prettify(insightPathState.slug)} | AxiTrades`;
    else if (sectionState) title = sectionState.slug === 'mcp' ? 'Connect MT5 to Claude (MCP) | AxiTrades' : sectionState.slug === 'mt4-webtrader' ? 'MT4 WebTrader | AxiTrades' : sectionState.slug === 'mt5-webtrader' ? 'MT5 WebTrader | AxiTrades' : `${prettify(sectionState.slug)} | AxiTrades`;
    else if (marketPath) title = marketPath.symbol ? `${marketPath.symbol} Live Price & Chart | AxiTrades` : `${prettify(marketPath.category)} Prices | AxiTrades`;
    else if (viewTitles[activeTab]) title = viewTitles[activeTab] as string;
    document.title = title;
  }, [activeTab, sectionState, marketPath, insightPathState]);

  const productView = activeTab === 'cfds' || activeTab === 'perpetuals' || activeTab === 'spot'
    ? (activeTab as ProductView)
    : undefined;

  const accountSeed = (user?.id || '').replace(/\D/g, '').slice(-7) || '0000001';

  // Account/money surfaces require an authenticated session — logged-out
  // visitors never see balances, deposits or the trading workspace.
  // 'funds' is deliberately public: it is the reference-matched "Deposits and
  // Withdrawals" page. The funding workspace itself lives on 'deposit', which
  // stays gated so a logged-out visitor never sees a balance or a form.
  const PROTECTED_VIEWS = new Set(['dashboard', 'deposit', 'quick_deposit', 'settings', 'profile', 'funding_history']);
  const SIGNED_OUT_ONLY = new Set(['login']);

  const renderView = () => {
    if (unknownPath) return <UnknownRoute path={unknownPath} />;
    if (PROTECTED_VIEWS.has(activeTab) && !user) {
      return <LoginGate view={activeTab} setView={setView} openSignUp={openSignUp} />;
    }
    /*
     * Sign-in and sign-up are for people who are not signed in. Rendering either
     * for a customer with a live session is the contradiction the brief calls
     * out, so they land on the trading workspace instead.
     */
    if (SIGNED_OUT_ONLY.has(activeTab) && user) {
      return <DashboardView balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} demoBalance={demoBalance} resetDemoAccount={resetDemoAccount} showToast={showToast} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} closedPositions={closedPositions} transactions={transactions} user={user} quotes={quotes} setView={setView} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />;
    }
    if (insightPathState?.slug) {
      return <InsightArticle slug={insightPathState.slug} showToast={showToast} navigate={navigateInsight} />;
    }

    if (sectionState) {
      switch (sectionState.kind) {
        case 'platform':
          if (sectionState.slug === 'mt4-webtrader') return <MT4Session showToast={showToast} setView={setView} />;
          if (sectionState.slug === 'mt5-webtrader') return <MT5Session showToast={showToast} setView={setView} />;
          return <PlatformPage slug={sectionState.slug as never} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} navigate={navigateSection} />;
        case 'demo':
          return <DemoAccountPage setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} />;
        case 'live':
          return <LivePricePage slug={sectionState.slug as never} quotes={quotes} navigate={navigateSection} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} onTradeSymbol={(sym) => { setMarketEntrySymbol(sym); setView('trading'); }} />;
        case 'academy':
          if (sectionState.slug === 'glossary') return <GlossaryPage kind="glossary" navigate={navigateSection} setView={setView} />;
          if (sectionState.slug === 'crypto-glossary') return <GlossaryPage kind="crypto-glossary" navigate={navigateSection} setView={setView} />;
          if (sectionState.slug === 'webinars') return <WebinarsPage setView={setView} showToast={showToast} />;
          return <EbooksPage setView={setView} showToast={showToast} />;
        case 'tool':
          if (sectionState.slug === 'simulator') return <SimulatorPage setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} />;
          if (sectionState.slug === 'holidays-calendar') return <HolidaysPage />;
          if (sectionState.slug === 'dividend-schedule') return <DividendsPage />;
          return <RolloversPage />;
        case 'company':
          if (sectionState.slug === 'careers') return <CareersPage setView={setView} showToast={showToast} />;
          if (sectionState.slug === 'csr') return <CsrPage setView={setView} />;
          if (sectionState.slug === 'sponsorship') return <SponsorshipPage setView={setView} />;
          return <ContactPage setView={setView} showToast={showToast} />;
        case 'mcp':
          return <McpPage setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} />;
        case 'funding':
          return <FundingRegionPage slug={sectionState.slug} navigate={navigateSection} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} />;
        case 'account':
          return <IslamicAccountPage setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} showToast={showToast} />;
      }
    }

    if (marketPath) {
      return marketPath.symbol
        ? <MarketInstrumentPage category={marketPath.category} symbol={marketPath.symbol} quotes={quotes} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} navigate={navigateMarket} onTradeSymbol={(sym) => { setMarketEntrySymbol(sym); setView('trading'); }} />
        : <MarketCategoryPage category={marketPath.category} quotes={quotes} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} navigate={navigateMarket} />;
    }

    switch (activeTab) {
      case 'markets':
        return <MarketDirectory quotes={quotes} navigate={navigateMarket} />;
      case 'trading':
      case 'webtrade':
        return <MarketsView quotes={quotes} setQuotes={setQuotes} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} showToast={showToast} balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} closedPositions={closedPositions} setClosedPositions={setClosedPositions} priceAlerts={priceAlerts} setPriceAlerts={setPriceAlerts} setView={setView} user={user} navigateMarket={navigateMarket} initialSymbol={marketEntrySymbol} onOpenBot={(symbol) => { setMarketEntrySymbol(symbol); setView('bot'); }} />;
      case 'platforms':
        return <PlatformsView onViewMarkets={() => setView('markets')} setView={setView} navigate={navigateSection} />;
      case 'accounts':
        return <AccountsView showToast={showToast} openSignUp={openSignUp} signUpStep={signUpStep} setSignUpStep={setSignUpStep} signupCountry={signupCountry} setView={setView} user={user} balance={balance} liveBalance={liveBalance} navigate={navigateSection} />;
      case 'funds':
        if (!user) return <FundingPage setView={setView} openSignUp={openSignUp} signedIn={false} navigate={navigateSection} />;
        return <FundsView user={user} balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} showToast={showToast} transactions={transactions} setTransactions={setTransactions} addTransaction={addTransaction} updateTransactionStatus={updateTransactionStatus} setView={setView} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />;
      case 'tools':
        return <ToolsView quotes={quotes} showToast={showToast} setView={setView} navigate={navigateSection} />;
      case 'academy':
        return <AcademyView setView={setView} showToast={showToast} navigate={navigateSection} />;
      case 'partners':
        return <PartnersView setView={setView} showToast={showToast} openSignUp={openSignUp} />;
      case 'support':
        return <SupportView showToast={showToast} />;
      case 'blog':
        return <BlogView showToast={showToast} navigate={navigateInsight} initialCategory={insightPathState?.category} />;
      case 'about':
        return <AboutView showToast={showToast} navigate={navigateSection} setView={setView} />;
      case 'legal':
        return <LegalView showToast={showToast} />;
      case 'select':
        return <AxiSelectView setView={setView} openSignUp={openSignUp} showToast={showToast} signedIn={Boolean(user)} />;
      case 'copy_trading':
        return <CopyTradingView setView={setView} />;
      case 'fees':
        return <FeesView setView={setView} quotes={quotes} />;
      case 'getting_started':
        return <GettingStartedView setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} />;
      case 'promotions':
        return <PromotionsView setView={setView} showToast={showToast} openSignUp={openSignUp} openQuickDeposit={() => setView('deposit')} />;
      case 'forex_vps':
        return <ForexVpsView setView={setView} showToast={showToast} openSignUp={openSignUp} />;
      case 'economic_calendar':
        return <EconomicCalendar setView={setView} showToast={showToast} standalone />;
      case 'settings':
        return <SettingsView user={user} showToast={showToast} setView={setView} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />;
      case 'dashboard':
        return <DashboardView balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} demoBalance={demoBalance} resetDemoAccount={resetDemoAccount} showToast={showToast} openPositions={openPositions} setOpenPositions={setOpenPositions} addOpenPosition={addOpenPosition} closedPositions={closedPositions} transactions={transactions} user={user} quotes={quotes} setView={setView} onOpenBot={(symbol) => { setMarketEntrySymbol(symbol); setView('bot'); }} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />;
      case 'login':
        return <LoginView setView={setView} showToast={showToast} openSignUp={openSignUp} openForgotPassword={() => setForgotOpen(true)} loginWithEmail={loginWithEmail} loginWithSocial={loginWithSocial} />;
      case 'deposit':
      case 'quick_deposit':
        // All customer funding routes use the same server-configured, manually
        // verified workflow. The legacy DepositPage exposed hard-coded methods.
        return <FundsView user={user} balance={balance} setBalance={setBalance} liveBalance={liveBalance} setLiveBalance={setLiveBalance} showToast={showToast} transactions={transactions} setTransactions={setTransactions} addTransaction={addTransaction} updateTransactionStatus={updateTransactionStatus} setView={setView} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} formatCurrency={formatCurrency} convertFromUSD={convertFromUSD} />;
      case 'profile':
        return <ProfileSettings showToast={showToast} setView={setView} user={user} logout={logout} displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />;
      case 'funding_history':
      case 'history':
        return <FundingHistory showToast={showToast} formatCurrency={formatCurrency} transactions={transactions} account={accountSeed} />;
      case 'mt4':
        return <MT4Session showToast={showToast} setView={setView} />;
      case 'mt5':
        return <MT5Session showToast={showToast} setView={setView} />;
      case 'bot':
        return <TradingBotView showToast={showToast} setView={setView} user={user} quotes={quotes} />;
      case 'assets':
        return <TradingAssets quotes={quotes} showToast={showToast} onOpenTerminal={(symbol) => { setMarketEntrySymbol(symbol); setView('trading'); }} />;
      default:
        if (productView) {
          return <ProductLanding product={productView as ProductView} quotes={quotes} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} />;
        }
        return <HomeView quotes={quotes} setView={setView} openSignUp={openSignUp} signedIn={Boolean(user)} navigate={navigateSection} />;
    }
  };

  if (emailAction) return <EmailActionPage />;

  /**
   * The login page is a standalone surface, matching Axi's own auth pages: no
   * site header, no footer callout, no floating support bubble. Keeping the
   * global chrome off it also stops the support bubble from sitting on top of
   * the Google button, which is a sign-in path customers need to reach.
   */
  if (activeTab === 'login') {
    return (
      <>
        <LoginView
          setView={setView}
          showToast={showToast}
          openSignUp={openSignUp}
          openForgotPassword={() => setForgotOpen(true)}
          loginWithEmail={loginWithEmail}
          loginWithSocial={loginWithSocial}
        />
        {/* These dialogs belong to the login surface, not to the site chrome.
            They must be mounted here too, or "Sign up" and "Forgot password?"
            would become dead buttons on the standalone page. */}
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
      </>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B0C0F] flex flex-col transition-colors">
      <Header currentView={activeTab} setView={setView} openSignUp={openSignUp} user={user} sessionChecked={sessionChecked} sessionUnavailable={sessionUnavailable} openCommand={() => setCommandOpen(true)} logout={logout} isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} navigate={navigateSection} />
      {activeTab !== 'home' && activeTab !== 'trading' && activeTab !== 'mobile-trading' ? (
        <LivePriceTicker quotes={quotes} onSelectSymbol={(symbol) => { setMarketEntrySymbol(symbol); setView('trading'); }} />
      ) : null}

      <main className="axi-content flex-grow">
        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {renderView()}
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer setView={setView} openSignUp={openSignUp} showCallout={true} signedIn={Boolean(user)} navigate={navigateSection} />

      {riskNoticeOpen && (
        <aside className="site-risk-strip" role="note" aria-label="Risk warning">
          <p className="home-shell" id="global-risk-banner">{RISK_NOTICE}</p>
          <button
            type="button"
            className="site-risk-strip-close"
            aria-label="Dismiss risk warning"
            onClick={() => setRiskNoticeOpen(false)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </aside>
      )}

      {/* One launcher only: the reference carries a single red chat circle
          bottom-right. The second WhatsApp disc was removed from the shell. */}
      <FloatingLiveSupportWidget setView={setView} showToast={showToast} />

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
