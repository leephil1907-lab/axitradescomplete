import AxiLogo from './AxiLogo';
import React, { useRef, useState } from 'react';
import { 
  Users, 
  ShieldAlert, 
  CheckCircle2, 
  ChevronRight, 
  Lock, 
  Sparkles, 
  RefreshCcw, 
  FileText, 
  Award,
  Wallet,
  Coins,
  CreditCard,
  Eye,
  EyeOff,
  Check,
  X,
  ShieldCheck,
  Mail,
  Globe,
  MapPin,
  Building2,
  Briefcase,
  PiggyBank,
  ArrowRight,
  Info,
  Maximize2,
  Layers,
  BarChart3,
  Gift
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ACCOUNT_TYPES } from '../data';
import CountrySelect from './CountrySelect';

interface AccountsViewProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  openSignUp: () => void;
  signUpStep: number;
  signupCountry?: string;
  setSignUpStep: React.Dispatch<React.SetStateAction<number>>;
  setView?: (view: any) => void;
  user?: any;
  balance?: number;
  liveBalance?: number;
  navigate?: (path: string) => void;
}

export default function AccountsView({ 
  showToast, 
  openSignUp, 
  signUpStep,
  signupCountry,
  setSignUpStep, 
  setView,
  user,
  balance = 0,
  liveBalance = 0,
  navigate
}: AccountsViewProps) {
  // Sheet pattern: a tab strip selects which tier card is featured.
  const [highlightTier, setHighlightTier] = useState<string>(ACCOUNT_TYPES[0].name);
  const [hubAccountTab, setHubAccountTab] = useState<'live' | 'demo'>('live');

  // Trading platform catalogue shown on the client account hub (unified page)
  const platformCards = [
    { key: 'MT4', name: 'MetaTrader 4', icon: Layers, tag: 'EAs & Algo Trading',
      blurb: 'The industry benchmark — expert advisors, custom indicators and one-click execution.',
      points: ['Full Expert Advisor (EA) support', 'Advanced charting & hedging', 'Raw ECN spreads on Pro ECN'] },
    { key: 'MT5', name: 'MetaTrader 5', icon: BarChart3, tag: 'Next-Gen Multi-Asset',
      blurb: 'Trade more markets with depth-of-market, 21 timeframes and 6 order types.',
      points: ['Level 2 market depth', '6 pending order types', 'Stocks, indices & crypto CFDs'] },
    { key: 'WEB', name: 'Axi WebTrader', icon: Globe, tag: 'Zero Install',
      blurb: 'The browser trading terminal built into AxiTrades — live quotes, charting and the order ticket, no download.',
      points: ['Live quotes, charting and order ticket', 'Depth of market and one-click trading', 'Practice demo and live account modes'] },
  ];

  // Master Onboarding Wizard Steps:
  // 0: Welcome greeting
  // 1: Interest checklist
  // 2: Country selection
  // 3: Email & password credential signup
  // 4: 2FA Selection (Keep Safe)
  // 5: 2FA Google Authenticator setup
  // 6: Personal details (Name & Title)
  // 7: Date of Birth (cont.)
  // 8: Residential Address
  // 9: Employment status
  // 10: Finances
  // 11: Source of Funds
  // 12: Set-up Account (Platform MT4/MT5, Tier, Axi Select toggle)
  // 13: Password for trading account
  // 14: Leverage and currency configuration
  // 15: Success explore platform
  // 16: Live Generated ECN credentials output screen
  
  const submissionLock = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  async function requestVerification() {
    if (resendingVerification) return;
    setResendingVerification(true);
    try {
      const response = await fetch('/api/auth/verification/resend', { method: 'POST', credentials: 'include' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Email verification is unavailable.');
      showToast(result.message || 'If verification is required, an email has been sent.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Email verification is unavailable.', 'error');
    } finally { setResendingVerification(false); }
  }

  const [wizardStep, setWizardStep] = useState<number>(0);
  /* Security-step state: enrolment payload, the code being typed, and what the
     server handed back once MFA was confirmed. */
  const [mfaQr, setMfaQr] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaRecovery, setMfaRecovery] = useState<string[] | null>(null);

  // Synchronize master application triggers (e.g. Header Open Account click)
  React.useEffect(() => {
    if (signUpStep === 1) {
      if (signupCountry) setFormData(previous => ({ ...previous, country: signupCountry }));
      setWizardStep(1);
      setSignUpStep(0); // Reset master trigger so it can fire again
    }
  }, [signUpStep, setSignUpStep, signupCountry]);
  
  // Registration and wizard state
  const [formData, setFormData] = useState({
    country: signupCountry || '',
    email: '',
    password: '',
    consentPrivacy: false,
    consentPromo: false,
    authMethod: 'Not enabled during registration',
    title: '',
    firstName: '',
    middleName: '',
    lastName: '',
    dobDay: '',
    dobMonth: '',
    dobYear: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    postcode: '',
    employment: '',
    avgIncome: '',
    savingsValue: '',
    sourceFunds: [] as string[],
    tradingPlatform: 'MT5', // 'MT5' or 'MT4'
    accountType: 'Standard', // 'Standard', 'Pro', 'USD Cent'
    joinAxiSelect: false,
    tradingPassword: '',
    currency: 'USD',
    leverage: '1:500'
  });

  // Checklist of interests
  const [interests, setInterests] = useState<Record<string, boolean>>({
    'Copy Trading': false,
    'Crypto Perpetual Futures': false,
    'Automated strategies': false,
    'MT4/ MT5': false,
    'Axi Select': false,
    "I'm not sure yet": false
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showTradingPassword, setShowTradingPassword] = useState(false);


  // State to generate secure live credentials
  const [generatedAccount, setGeneratedAccount] = useState<{
    loginId: number;
    server: string;
    passkey: string;
    tier: string;
    currency: string;
    platform: string;
    leverage: string;
  } | null>(null);

  // Helper validation for Password Requirements
  const passwordRules = {
    lengthMin: formData.password.length >= 8,
    lengthMax: formData.password.length <= 15 && formData.password.length > 0,
    hasLower: /[a-z]/.test(formData.password),
    hasUpper: /[A-Z]/.test(formData.password),
    hasNumber: /[0-9]/.test(formData.password),
    hasSpecial: /[#%@!$*&_+\-=]/.test(formData.password)
  };

  const tradingPasswordRules = {
    lengthMin: formData.tradingPassword.length >= 8,
    lengthMax: formData.tradingPassword.length <= 15 && formData.tradingPassword.length > 0,
    hasLower: /[a-z]/.test(formData.tradingPassword),
    hasUpper: /[A-Z]/.test(formData.tradingPassword),
    hasNumber: /[0-9]/.test(formData.tradingPassword),
    hasSpecial: /[#%@!$*&_+\-=]/.test(formData.tradingPassword)
  };

  const handleInput = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData(prev => ({ ...prev, [name]: checked }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const toggleInterest = (key: string) => {
    setInterests(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleSourceFundsToggle = (val: string) => {
    setFormData(prev => {
      const current = [...prev.sourceFunds];
      if (current.includes(val)) {
        return { ...prev, sourceFunds: current.filter(x => x !== val) };
      } else {
        return { ...prev, sourceFunds: [...current, val] };
      }
    });
  };

  const validateAndNext = async () => {
    // Custom validation logic per step
    if (wizardStep === 1) {
      // Interest survey
      const selectedCount = Object.values(interests).filter(Boolean).length;
      if (selectedCount === 0) {
        showToast('Please select at least one interest to proceed or click skip.', 'info');
        return;
      }
      setWizardStep(2);
    } 
    else if (wizardStep === 2) {
      // Country of residence modal
      if (!formData.country) {
        showToast('Please specify your country of residence.', 'error');
        return;
      }
      setWizardStep(3);
    } 
    else if (wizardStep === 3) {
      // Email and password sign-up credentials
      if (!formData.email || !formData.password) {
        showToast('Please provide your email address and password credentials.', 'error');
        return;
      }
      if (!formData.email.includes('@')) {
        showToast('Please provide a valid email structure.', 'error');
        return;
      }
      // Check password rules
      const isValid = Object.values(passwordRules).every(Boolean);
      if (!isValid) {
        showToast('Your password must fulfill all specified baseline safety requirements.', 'error');
        return;
      }
      if (!formData.consentPrivacy) {
        showToast('Consent to the GDPR Privacy Policy is mandatory.', 'error');
        return;
      }
      

      setWizardStep(4);
    } 
    else if (wizardStep === 5) { setWizardStep(6); } 
    else if (wizardStep === 6) {
      // Legal name
      if (!formData.title || !formData.firstName || !formData.lastName) {
        showToast('Please specify your title, first name, and last name.', 'error');
        return;
      }
      setWizardStep(7);
    } 
    else if (wizardStep === 7) {
      // DOB check (basic check)
      const day = parseInt(formData.dobDay);
      const month = parseInt(formData.dobMonth);
      const year = parseInt(formData.dobYear);
      if (!day || !month || !year || day < 1 || day > 31 || month < 1 || month > 12 || year < 1920 || year > 2008) {
        showToast('Please specify a valid Date of Birth. Retail CFD accounts require ages 18 or above.', 'error');
        return;
      }
      setWizardStep(8);
    } 
    else if (wizardStep === 8) {
      // Residential Address
      if (!formData.addressLine1 || !formData.city) {
        showToast('Please specify your residential address line and city.', 'error');
        return;
      }
      setWizardStep(9);
    } 
    else if (wizardStep === 9) {
      // Employment
      if (!formData.employment) {
        showToast('Please select your current employment categorization status.', 'error');
        return;
      }
      setWizardStep(10);
    } 
    else if (wizardStep === 10) {
      // Finances
      if (!formData.avgIncome || !formData.savingsValue) {
        showToast('Please specify your approximate financial ranges.', 'error');
        return;
      }
      setWizardStep(11);
    } 
    else if (wizardStep === 11) {
      // Source of funds
      if (formData.sourceFunds.length === 0) {
        showToast('Please select at least one primary source of funding.', 'error');
        return;
      }
      setWizardStep(12);
    } 
    else if (wizardStep === 12) {
      // Trading Platform & Account Type
      setWizardStep(13);
    } 
    else if (wizardStep === 13) {
      // Trading Account Password setup
      if (!formData.tradingPassword) {
        showToast('Please configure a password for your terminal interface.', 'error');
        return;
      }
      const isValid = Object.values(tradingPasswordRules).every(Boolean);
      if (!isValid) {
        showToast('Terminal access code must satisfy all security parameters.', 'error');
        return;
      }
      setWizardStep(14);
    } 
    else if (wizardStep === 14) {
      if (submissionLock.current) return;
      submissionLock.current = true;
      setSubmitting(true);
      const emailValue = formData.email.trim().toLowerCase();
      const payload = {
        email: emailValue,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        phone: '',
        country: formData.country,
        accountType: formData.accountType,
        tradingPlatform: formData.tradingPlatform,
        leverage: formData.leverage,
        currency: formData.currency,
        employment: formData.employment,
        avgIncome: formData.avgIncome,
        savingsValue: formData.savingsValue,
        sourceFunds: formData.sourceFunds,
        authMethod: formData.authMethod,
        title: formData.title,
        dateOfBirth: formData.dobYear && formData.dobMonth && formData.dobDay ? `${formData.dobYear}-${formData.dobMonth.padStart(2, '0')}-${formData.dobDay.padStart(2, '0')}` : '',
        addressLine1: formData.addressLine1,
        addressLine2: formData.addressLine2,
        city: formData.city,
      };
      try {
        const response = await fetch('/api/auth/register', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'The account service could not complete registration.');
        window.dispatchEvent(new Event('axi_session_changed'));
        setGeneratedAccount(null);
        showToast(result.verificationEmailSent ? 'Account created. Check your email to verify your address; your application is pending review.' : 'Account created. Email verification could not be sent yet; use Resend Verification from your account. Your application is pending review.', result.verificationEmailSent ? 'success' : 'info');
        /*
         * Straight into the security step rather than the success screen: the
         * account exists now, so this is the one moment where the person is
         * already authenticated and can enrol a second factor in context.
         * Skipping is allowed — MFA can be enabled later from the account — but
         * offering it here is what gets it adopted.
         */
        setWizardStep(15);
      } catch (err: any) {
        showToast(err?.message || 'Unable to complete registration. Please try again.', 'error');
      } finally {
        submissionLock.current = false;
        setSubmitting(false);
      }
    }
  };

  // Skip step 1 interest survey
  const handleSkipInterests = () => {
    setWizardStep(2);
    showToast('Survey skipped. Redirecting to country residence checklist...', 'info');
  };

  // Reset helper
  const handleResetWizard = () => {
    setFormData({
      country: '',
      email: '',
      password: '',
      consentPrivacy: false,
      consentPromo: false,
      authMethod: 'Not enabled during registration',
      title: '',
      firstName: '',
      middleName: '',
      lastName: '',
      dobDay: '',
      dobMonth: '',
      dobYear: '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      postcode: '',
      employment: '',
      avgIncome: '',
      savingsValue: '',
      sourceFunds: [],
      tradingPlatform: 'MT5',
      accountType: 'Standard',
      joinAxiSelect: false,
      tradingPassword: '',
      currency: 'USD',
      leverage: '1:500'
    });
    setInterests({
      'Copy Trading': false,
      'Crypto Perpetual Futures': false,
      'Automated strategies': false,
      'MT4/ MT5': false,
      'Axi Select': true,
      "I'm not sure yet": false
    });
    setGeneratedAccount(null);
    setWizardStep(0);
  };

  /*
   * The wizard's step numbers are sparse (0,1,3,4,6..16) because a couple of
   * screens were retired, so the raw index must not be shown to the customer.
   * Progress is computed against the real sequence instead: "Step 4 of 14" was
   * wrong in both directions before.
   */
  const WIZARD_STEPS = [1, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] as const;
  const stepOrdinal = WIZARD_STEPS.indexOf(wizardStep as any) + 1;
  const totalSteps = WIZARD_STEPS.length;
  const getProgressPercentage = () => {
    if (stepOrdinal <= 0) return 0;
    return Math.min(100, Math.round((stepOrdinal / totalSteps) * 100));
  };

  // If user is already logged in, show their Axi Account Management Hub
  if (user) {
    const hubFirstName = (user as any)?.displayName ? String((user as any).displayName).trim().split(/\s+/)[0] : '';
    const hubPlatform = String((user as any)?.tradingPlatform || 'MT5').toUpperCase();
    const hubAccountType = String((user as any)?.accountType || 'Standard');
    const hubEmailVerified = Boolean((user as any)?.emailVerified);
    const hubDemoBalance = typeof (user as any)?.demoBalance === 'number' ? Number((user as any).demoBalance) : null;
    const hubJoinSelect = (user as any)?.joinAxiSelect === true;
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto space-y-8">
          
          {/* Header Banner — Axi portal dashboard parity: red welcome hero */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#F40009] via-[#E3000F] to-[#B51632] px-6 py-7 shadow-md">
            <div className="absolute -right-8 -top-10 h-44 w-44 rounded-full bg-white/10 blur-2xl pointer-events-none" aria-hidden="true" />
            <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-white/70 mb-1">Axi Client Portal</p>
                <h1 className="text-2xl md:text-3xl font-medium text-white tracking-tight leading-tight">
                  Welcome{hubFirstName ? ` to Axi, ${hubFirstName}` : ' to Axi'}
                </h1>
                <p className="mt-1.5 text-sm font-semibold text-[#FFCC00] leading-relaxed max-w-md">
                  Top trading tools at your fingertips. Manage your accounts, funds, and explore the most popular markets.
                </p>
              </div>
              <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                <button
                  type="button"
                  onClick={() => setView && setView('trading')}
                  className="bg-[#FFCC00] hover:bg-[#F6CB3C] text-slate-950 font-black text-xs uppercase tracking-wider px-5 py-3 rounded-xl shadow-md transition cursor-pointer flex items-center gap-2"
                >
                  <span>Open web terminal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setView && setView('funds')}
                  className="bg-white hover:bg-white/90 text-[#B51632] font-black text-xs uppercase tracking-wider px-4 py-3 rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Deposit funds</span>
                </button>
              </div>
            </div>
          </div>

          {/* Accounts — Axi portal parity: Live/Demo tabs with account cards */}
          <div>
            <h2 className="flex items-center gap-2 text-xl font-medium text-slate-950 tracking-tight">
              <span className="text-[#E3000F] font-black" aria-hidden="true">/</span> Accounts
            </h2>
            <div className="mt-3 flex items-center gap-6 border-b border-slate-200" role="tablist" aria-label="Account type">
              {(['live', 'demo'] as const).map((tab) => (
                <button key={tab} type="button" role="tab" aria-selected={hubAccountTab === tab} onClick={() => setHubAccountTab(tab)} className={`relative pb-2.5 text-sm font-semibold capitalize transition cursor-pointer ${hubAccountTab === tab ? 'text-slate-950' : 'text-slate-400 hover:text-slate-700'}`}>
                  {tab}
                  {hubAccountTab === tab && <span className="absolute inset-x-0 -bottom-px h-[2px] bg-slate-950" aria-hidden="true" />}
                </button>
              ))}
            </div>

            {hubAccountTab === 'live' ? (
              <div className="mt-4 flex flex-col gap-4">
                {hubJoinSelect && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#0C0C0D] px-2 py-1 text-[10px] font-black tracking-wider text-[#FF5A5A]">AXI SELECT</span>
                        <span className="rounded-md bg-gradient-to-r from-[#E4002E] to-[#FF7A00] px-2 py-1 text-[10px] font-black tracking-wider text-white">MT5</span>
                        <span className="text-sm font-bold text-slate-900">Standard</span>
                        <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[9px] font-black tracking-widest text-amber-700">PENDING</span>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Status</p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900">Application under review</p>
                      </div>
                      <button type="button" onClick={() => setView && setView('select')} className="rounded-xl bg-[#FFCC00] px-5 py-2.5 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-sm transition hover:bg-[#F6CB3C] cursor-pointer">View Axi Select</button>
                    </div>
                  </div>
                )}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-gradient-to-r from-[#E4002E] to-[#FF7A00] px-2 py-1 text-[10px] font-black tracking-wider text-white">{hubPlatform}</span>
                      <span className="text-sm font-bold text-slate-900">{hubAccountType}</span>
                      <span className={`rounded-md border px-2 py-1 text-[9px] font-black tracking-widest ${hubEmailVerified ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-300 bg-amber-50 text-amber-700'}`}>{hubEmailVerified ? 'VERIFIED' : 'PENDING'}</span>
                    </div>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">USD {balance.toFixed(2)} <Info className="w-4 h-4 text-slate-400" aria-hidden="true" /></span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Status</p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900">{hubEmailVerified ? 'Verified — sign in to your terminal to trade' : 'Application under review'}</p>
                    </div>
                    <button type="button" onClick={() => setView && setView('academy')} className="rounded-xl bg-[#FFCC00] px-5 py-2.5 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-sm transition hover:bg-[#F6CB3C] cursor-pointer">Learn to trade</button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-1 text-[10px] font-black tracking-wider text-white">DEMO</span>
                    <span className="text-sm font-bold text-slate-900">Practice account</span>
                  </div>
                  {hubDemoBalance !== null && <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">USD {hubDemoBalance.toFixed(2)} <Info className="w-4 h-4 text-slate-400" aria-hidden="true" /></span>}
                </div>
                <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Status</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">Demo — practice with virtual funds</p>
                  </div>
                  <button type="button" onClick={() => setView && setView('trading')} className="rounded-xl bg-[#FFCC00] px-5 py-2.5 text-[11px] font-black uppercase tracking-wider text-slate-950 shadow-sm transition hover:bg-[#F6CB3C] cursor-pointer">Open demo terminal</button>
                </div>
              </div>
            )}
          </div>

          {/* 100% Deposit Bonus promo */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#FFD250] via-[#F5CE47] to-[#E8B93A] p-[1px] shadow-lg">
            <div className="relative overflow-hidden rounded-[15px] bg-[#FFF7DE] px-6 py-6">
              <div className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[#F5CE47]/40 blur-2xl" />
              <div className="absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-[#E3000F]/10 blur-2xl" />
              <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#E3000F] text-white shadow-md">
                    <Gift className="h-7 w-7" />
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3000F] px-2.5 py-1 text-[9px] font-semibold tracking-widest text-white">
                      Limited-time offer
                    </span>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-950">
                      100% Deposit Bonus
                    </h2>
                    <p className="mt-1 max-w-2xl text-xs font-semibold text-slate-600 leading-relaxed">
                      Deposit funds and receive a <span className="font-black text-slate-950">100% match as non-withdrawable trading credit</span> (up to the
                      published bonus cap) — doubling your buying power instantly. Bonus is credited as leverage-boosting trading credit;
                      profits are yours to keep. Standard T&amp;Cs and eligibility apply.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-end">
                  <button type="button" onClick={() => setView && setView('funds')}
                    className="rounded-xl bg-[#E3000F] px-6 py-3 text-xs font-semibold tracking-wider text-white shadow-md transition hover:bg-red-700 cursor-pointer flex items-center justify-center gap-2">
                    <Wallet className="h-4 w-4" /> Claim 100% bonus
                  </button>
                  <button type="button" onClick={() => { showToast('100% matched as trading credit on qualifying deposits. Bonus is not withdrawable — profits are. Full terms apply.', 'info'); }}
                    className="rounded-xl border border-slate-300 bg-white/70 px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-700 transition hover:bg-white cursor-pointer">
                    Read how it works
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Trading Platforms — MT4 / MT5 / WebTrader */}
          <div id="choose-your-platform" className="scroll-mt-24">
            <div className="mb-4 flex items-end justify-between">
              <div>
                <h3 className="text-sm font-semibold tracking-wider text-slate-900">
                  Choose your platform
                </h3>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  Every Axi Trading Account runs on the platform you prefer — MetaTrader 4, MetaTrader 5 or the browser-based Axi WebTrader.
                </p>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {platformCards.map((p) => {
                const PIcon = p.icon;
                return (
                  <div key={p.key} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:shadow-md hover:border-[#E3000F]/40">
                    <div className="flex items-center justify-between">
                      <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#E3000F]/10 text-[#E3000F]">
                        <PIcon className="h-5.5 w-5.5" />
                      </div>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-semibold tracking-wider text-slate-500">{p.tag}</span>
                    </div>
                    <h4 className="mt-3 text-base font-black text-slate-950">{p.name}</h4>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">{p.blurb}</p>
                    <ul className="mt-3 space-y-1.5">
                      {p.points.map((pt) => (
                        <li key={pt} className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          {pt}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                        Session ready
                      </span>
                      <span className="text-[11px] font-black text-slate-800">USD {balance.toFixed(2)}</span>
                    </div>
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <button type="button"
                        onClick={() => setView && setView(p.key === 'MT4' ? 'mt4' : p.key === 'MT5' ? 'mt5' : 'trading')}
                        className="w-full rounded-xl bg-[#E4002E] px-3 py-2.5 text-[11px] font-black uppercase tracking-wider text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#B51632] cursor-pointer">
                        {p.key === 'WEB' ? 'Open web terminal' : `Open ${p.key} session`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Trading access — sessions are live; MT logins are partner-broker issued */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold tracking-wider text-slate-900">Your trading access</h3>
                <p className="mt-1 max-w-xl text-[11px] font-semibold leading-5 text-slate-500">
                  Trade right here in the Axi WebTrader, or sign in with your broker-issued MT4/MT5 login in the partner-broker terminals. Additional MT logins are issued by the broker when your account is activated — open a session and sign in inside MetaTrader.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setView && setView('mt5')} className="rounded-xl bg-[#E4002E] px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#B51632] cursor-pointer">Open MT5 session</button>
                <button type="button" onClick={() => setView && setView('mt4')} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[11px] font-black uppercase tracking-wider text-slate-700 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] cursor-pointer">Open MT4 session</button>
              </div>
            </div>
          </div>

          {/* Account Tier Comparison Below */}
          <div className="w-full text-center pt-8 border-t border-slate-200">
            <div className="mb-6">
              <span className="text-[#E3000F] text-xs font-black tracking-widest uppercase bg-red-50 border border-red-100 px-3.5 py-1.5 rounded-full">
                Account Parameters
              </span>
              <h3 className="text-[1.35rem] font-medium text-slate-900 tracking-tight mt-2.5">
                Axi STP Liquidity Feed Comparison
              </h3>
            </div>

            <div className="flex flex-wrap justify-center gap-2 mb-6" role="tablist" aria-label="Account tiers">
              {ACCOUNT_TYPES.map(tier => {
                const label = tier.name.replace(' Account', '');
                const active = highlightTier === tier.name;
                return (
                  <button
                    key={tier.name}
                    type="button"
                    role="tab"
                    aria-pressed={active}
                    onClick={() => setHighlightTier(tier.name)}
                    className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer border ${active ? 'bg-[#E3000F] text-white border-[#E3000F] shadow-md shadow-red-500/20' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {ACCOUNT_TYPES.map((tier) => (
                <div 
                  key={tier.name}
                  className={`rounded-2xl p-6 flex flex-col justify-between bg-white text-left transition-all ${highlightTier === tier.name ? 'border-2 border-[#E3000F] shadow-lg shadow-red-500/10 ring-1 ring-red-500/20' : 'border border-slate-200 shadow-xs'}`}
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                      <h4 className="text-sm font-black text-slate-950 uppercase">{tier.name}</h4>
                      <span className="text-[9px] font-black text-[#E3000F] bg-red-50 px-2 py-0.5 rounded border border-red-100 uppercase tracking-wider">
                        {tier.badge}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 font-semibold leading-relaxed mb-4">
                      {tier.description}
                    </p>

                    <div className="flex flex-col gap-2.5 text-[10px] font-bold text-slate-500 mb-6">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span>Spreads from</span>
                        <span className="text-slate-850 font-black font-mono">{tier.spreadsFrom}</span>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span>Commission</span>
                        <span className="text-slate-850 font-black font-mono">{tier.commission}</span>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span>Max Leverage</span>
                        <span className="text-slate-850 font-black font-mono">{tier.maxLeverage}</span>
                      </div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                        <span>Min Deposit</span>
                        <span className="text-slate-850 font-black font-mono">{tier.minDeposit}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      document.getElementById('choose-your-platform')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="w-full rounded-xl bg-[#E4002E] py-3 text-[10px] font-black uppercase tracking-wider text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#B51632] cursor-pointer"
                  >
                    Open {tier.name}
                  </button>
                </div>
              ))}
            </div>

            {/* Account Benefits — grounded in features this site actually ships */}
            <div className="pt-8 border-t border-slate-200 mt-8 text-left">
              <h3 className="text-sm font-black text-slate-950 uppercase tracking-wide mb-5">Account Benefits</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { icon: 'Support', title: '24/5 Expert Support', note: 'Live chat, tickets and help centre', view: 'support' },
                  { icon: 'Tools', title: 'Advanced Trading Tools', note: 'Calculators, calendar and alerts', view: 'tools' },
                  { icon: 'Insights', title: 'Market Insights', note: 'Economic calendar and analysis', view: 'economic_calendar' },
                  { icon: 'Funding', title: 'Flexible Funding', note: 'Cards, bank wire, e-wallets and crypto', view: 'funds' },
                ].map(benefit => (
                  <button
                    key={benefit.title}
                    type="button"
                    onClick={() => setView(benefit.view)}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-left hover:border-[#E3000F]/40 hover:bg-white transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#E3000F]">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" /> {benefit.icon}
                    </span>
                    <p className="mt-2 text-sm font-black text-slate-900">{benefit.title}</p>
                    <p className="mt-1 text-xs text-slate-500 leading-5">{benefit.note}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

        </div>
      </div>
    );
  }

  if (wizardStep === 2) return <section className="reference-country-page">
    <div className="reference-country-banner"><AxiLogo variant="white" size="md" /></div>
    <form onSubmit={event => { event.preventDefault(); validateAndNext(); }}>
      <h1>Sign up</h1>
      <p>Already an Axi trader? <button type="button" onClick={() => setView?.('login')}>Log in here</button></p>
      <label className="block mb-2" id="signup-country-page-label">Country of Residence</label>
      <CountrySelect
        value={formData.country}
        onChange={country => setFormData(previous => ({ ...previous, country }))}
        placeholder="Select your country"
        className="mb-5"
      />
      <button type="submit" className="reference-country-continue">Continue</button>
    </form>
  </section>;

  return (
    <div className="account-application min-h-screen flex flex-col items-center justify-start py-8 px-3 sm:px-4 relative overflow-hidden">
      
      {/* Absolute floating background shapes matching brand red/yellow/white colors */}
      <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] bg-brand-red/5 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] bg-brand-yellow/5 rounded-full blur-3xl pointer-events-none"></div>

      {/* Real-time brand red header progress bar */}
      {wizardStep > 0 && wizardStep < 16 && (
        <div className="fixed top-0 left-0 right-0 h-1.5 bg-slate-200 z-50">
          <motion.div 
            className="h-full bg-[#E3000F]" 
            initial={{ width: '0%' }}
            animate={{ width: `${getProgressPercentage()}%` }}
            transition={{ duration: 0.3 }}
          ></motion.div>
        </div>
      )}

      {/* Main interactive Wizard Card Container */}
      <div className="w-full max-w-[560px] relative flex flex-col">
        
        {/* Onboarding top branding — Axi wizard parity: red word-mark + step dots */}
        <div className="px-4 sm:px-8 pt-6 pb-2">
          <div className="flex items-center justify-between gap-4">
            <AxiLogo variant="red" size="lg" />
            {wizardStep > 0 && wizardStep < 16 && (
              <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                {stepOrdinal > 0 ? `Step ${stepOrdinal} of ${totalSteps}` : `Step ${totalSteps} of ${totalSteps}`}
              </span>
            )}
          </div>
          {wizardStep > 0 && wizardStep < 16 && (
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              {WIZARD_STEPS.map((step) => (
                <span
                  key={step}
                  className={`h-1.5 rounded-full transition-all duration-300 ${wizardStep === step ? 'w-7 bg-[#E3000F]' : 'w-1.5 bg-slate-300'}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Dynamic Screen View Controller via Framer Motion */}
        <div className="p-4 sm:p-8 flex-grow">
          <AnimatePresence mode="wait">
            
            {/* STEP 0: WELCOME GREETING SCREEN */}
            {wizardStep === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="flex flex-col items-center text-center py-6"
              >
                <div className="relative mb-6">
                  {/* Floating particles visual container */}
                  <div className="w-24 h-24 rounded-full bg-red-50 flex items-center justify-center text-red-500 border border-red-100 shadow-inner">
                    <Sparkles className="w-12 h-12 text-[#E3000F]" />
                  </div>
                  <span className="absolute bottom-0 right-1 w-5 h-5 rounded-full bg-brand-yellow flex items-center justify-center text-[10px] text-brand-dark font-black shadow border border-white">★</span>
                </div>

                <h1 className="workspace-title text-slate-900 mb-3">
                  Welcome to Axi!
                </h1>
                
                <p className="text-slate-500 text-xs sm:text-sm font-semibold max-w-md leading-relaxed mb-8">
                  Complete your account application. Verification and review are required before any additional services can become available.
                </p>

                <div className="w-full flex flex-col gap-3">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setWizardStep(1)}
                    className="w-full auth-primary font-black text-xs sm:text-sm py-4 rounded-xl shadow-md uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                  >
                    Start Onboarding Application <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </motion.button>
                  
                  <button type="button" onClick={() => setView && setView('login')} className="text-sm font-semibold text-[#ad0010] underline cursor-pointer">Already registered? Log in</button>
                </div>
              </motion.div>
            )}

            {/* STEP 1: INTEREST SURVEY */}
            {wizardStep === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    What are you interested in?
                  </h2>
                  <p className="text-slate-400 text-[11px] font-semibold mt-1">
                    Select the markets or account features you want to explore.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 my-2">
                  {Object.keys(interests).map((key) => {
                    const isChecked = interests[key];
                    return (
                      <div
                        key={key}
                        onClick={() => toggleInterest(key)}
                        className={`border rounded-2xl p-4 flex items-center justify-between cursor-pointer transition bg-white shadow-xs ${
                          isChecked 
                            ? 'bg-white border-[#E3000F] ring-2 ring-[#E3000F]/25' 
                            : 'bg-white border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <span className="text-sm font-semibold text-slate-900">{key}</span>
                        <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                          isChecked ? 'bg-[#E3000F] border-[#E3000F] text-white' : 'border-slate-300'
                        }`}>
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[4]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={handleSkipInterests}
                    className="flex-1 bg-white hover:bg-slate-50 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Skip
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 3: EMAIL & PASSWORD CREDENTIAL SIGNUP */}
            {wizardStep === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.5rem] font-normal text-[#16161A] tracking-tight">
                    Sign up
                  </h2>
                  <p className="text-[#3D3D42] text-[0.9rem] mt-1 leading-[1.5]">
                    Log in or create your new account by switching to &lsquo;Sign up&rsquo; below.
                  </p>
                </div>

                <div className="flex flex-col gap-4 text-xs">
                  {/* Notched fieldset language, matching the login page and the
                      Axi auth reference: the label rides on the border. */}
                  <fieldset className="axi-field">
                    <legend className="axi-legend">Email address <span aria-hidden="true">*</span></legend>
                    <input
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleInput}
                      placeholder=" "
                      autoComplete="email"
                      aria-label="Email address"
                      className="axi-field-input"
                    />
                  </fieldset>

                  <div className="flex flex-col gap-1.5 relative">
                    <fieldset className="axi-field">
                      <legend className="axi-legend">Password <span aria-hidden="true">*</span></legend>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          name="password"
                          value={formData.password}
                          onChange={handleInput}
                          placeholder=" "
                          autoComplete="new-password"
                          aria-label="Password"
                          className="axi-field-input pr-12"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#8A8A8E] hover:text-[#16161A] transition"
                        >
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                    </fieldset>

                    {/* Live Password Safety Rules */}
                    {formData.password.length > 0 && (
                      <div className="bg-slate-50 border border-slate-150 rounded-lg p-3.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] mt-1.5">
                        <div className="col-span-2 text-[10px] uppercase font-black text-slate-400 tracking-wider mb-0.5">Password Strength Checklist:</div>
                        <div className="flex items-center gap-1.5 font-bold">
                          {passwordRules.lengthMin ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300"></div>}
                          <span className={passwordRules.lengthMin ? 'text-emerald-600' : 'text-slate-500'}>Min 8 chars</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold">
                          {passwordRules.lengthMax ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300"></div>}
                          <span className={passwordRules.lengthMax ? 'text-emerald-600' : 'text-slate-500'}>Max 15 chars</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold">
                          {passwordRules.hasLower ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300"></div>}
                          <span className={passwordRules.hasLower ? 'text-emerald-600' : 'text-slate-500'}>Lower case (a-z)</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold">
                          {passwordRules.hasUpper ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300"></div>}
                          <span className={passwordRules.hasUpper ? 'text-emerald-600' : 'text-slate-500'}>Upper case (A-Z)</span>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold col-span-2">
                          {passwordRules.hasNumber && passwordRules.hasSpecial ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <div className="w-3.5 h-3.5 rounded-full border border-slate-300"></div>}
                          <span className={passwordRules.hasNumber && passwordRules.hasSpecial ? 'text-emerald-600' : 'text-slate-500'}>Numbers & special chars (# % @ ! etc.)</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Documents review — Axi wizard parity: agreements listed before agreeing */}
                  <div className="flex flex-col gap-3 mt-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Review and agree</p>
                      <p className="text-[11px] font-semibold text-slate-500 mt-0.5 leading-relaxed">
                        Please review the agreements that apply to your account before continuing.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {[
                        { label: 'Client Agreement', hash: '#client-agreement' },
                        { label: 'Product Schedule', hash: '#product-schedule' },
                        { label: 'Axi Select Terms', hash: '#axi-select-terms' },
                        { label: 'Cryptoasset Product Information', hash: '#cryptoasset-information' },
                        { label: 'Privacy Policy', hash: '#privacy-policy' },
                        { label: 'Terms & Conditions', hash: '#terms-and-conditions' },
                      ].map((doc) => (
                        <button
                          key={doc.label}
                          type="button"
                          onClick={() => { window.location.hash = doc.hash; setView && setView('legal'); }}
                          className="flex items-center justify-between w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-left cursor-pointer transition hover:border-[#E3000F]/40"
                        >
                          <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                            <FileText className="w-4 h-4 text-[#E3000F]" aria-hidden="true" />
                            {doc.label}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                    <label className="flex items-start gap-2.5 cursor-pointer font-bold text-[11px] text-slate-600 select-none">
                      <input
                        type="checkbox"
                        name="consentPrivacy"
                        checked={formData.consentPrivacy}
                        onChange={handleInput}
                        className="mt-0.5 accent-[#E3000F] rounded cursor-pointer w-4 h-4 shrink-0"
                      />
                      <span>I agree to the Terms &amp; Conditions, Client Agreement, Product Schedule, Axi Select Terms, Cryptoasset Product Information and Privacy Policy. *</span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer font-bold text-[11px] text-slate-600 select-none">
                      <input
                        type="checkbox"
                        name="consentPromo"
                        checked={formData.consentPromo}
                        onChange={handleInput}
                        className="mt-0.5 accent-[#E3000F] rounded cursor-pointer w-4 h-4 shrink-0"
                      />
                      <span>I would like to receive free market analysis or promotional content from Axi.</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-col gap-4 mt-2">
                  <button
                    onClick={validateAndNext}
                    className="w-full auth-primary font-black text-xs py-4 rounded-xl uppercase tracking-wider shadow-md cursor-pointer flex items-center justify-center gap-1"
                  >
                    Continue <ChevronRight className="w-4 h-4 stroke-[3.5]" />
                  </button>

                  <div className="text-center">
                    <span className="text-[11px] text-slate-500 font-bold">
                      Already have an Axi account? <span onClick={() => setView && setView('login')} className="text-[#E3000F] font-black underline cursor-pointer hover:text-red-700">Log in here</span>
                    </span>
                  </div>

                </div>
              </motion.div>
            )}

            {/* STEP 4: ACCOUNT SECURITY INFORMATION */}
            {wizardStep === 4 && (
              <motion.div key="step-4" initial={{opacity:0,x:20}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-20}} className="flex flex-col gap-6 text-left">
                <div className="text-center py-2 flex flex-col items-center">
                  <Lock className="w-12 h-12 text-[#E3000F] mb-2" />
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">Account security</h2>
                  <p className="text-slate-500 text-xs font-semibold mt-2 leading-relaxed">
                    Your account uses server-managed sign-in sessions and email verification. You can add an authenticator app as a second factor when you finish signing up — we will offer it on the next step.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  Two-factor authentication is not switched on yet. You can enable it in one minute at the end of this application, or later from Settings → Security.
                </div>
                <div className="pt-2 border-t border-slate-100 flex justify-between">
                  <button type="button" onClick={() => setWizardStep(3)} className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs px-5 py-3 rounded-xl uppercase transition">Back</button>
                  <button type="button" onClick={() => { setFormData(prev => ({...prev,authMethod:'Authenticator app available after registration'})); setWizardStep(6); }} className="auth-primary font-black text-xs px-6 py-3 rounded-xl uppercase">Continue <ArrowRight className="inline w-4 h-4 ml-1"/></button>
                </div>
              </motion.div>
            )}

            {/* STEP 6: PERSONAL DETAILS (NAME & TITLE) */}
            {wizardStep === 6 && (
              <motion.div
                key="step-6"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Personal details
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    Please enter your full legal name exactly as it appears on your ID document. We'll use this to verify your identity.
                  </p>
                </div>

                <div className="flex flex-col gap-4 font-bold text-xs">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Title *</label>
                    <select
                      name="title"
                      value={formData.title}
                      onChange={handleInput}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition font-extrabold cursor-pointer"
                    >
                      <option value="">Please select</option>
                      <option value="Mr.">Mr.</option>
                      <option value="Mrs.">Mrs.</option>
                      <option value="Ms.">Ms.</option>
                      <option value="Dr.">Dr.</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">First Name (as shown on your ID) *</label>
                    <input
                      type="text"
                      name="firstName"
                      value={formData.firstName}
                      onChange={handleInput}
                      placeholder="Enter legal first name"
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Middle Name (optional, as shown on your ID)</label>
                    <input
                      type="text"
                      name="middleName"
                      value={formData.middleName}
                      onChange={handleInput}
                      placeholder="Enter legal middle name"
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Last Name (as shown on your ID) *</label>
                    <input
                      type="text"
                      name="lastName"
                      value={formData.lastName}
                      onChange={handleInput}
                      placeholder="Enter legal last name"
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(4)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 7: DATE OF BIRTH */}
            {wizardStep === 7 && (
              <motion.div
                key="step-7"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Personal Details (cont.)
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    Please enter your date of birth as shown on your ID.
                  </p>
                  <p className="text-[#E3000F] text-[10px] font-bold uppercase tracking-wide mt-1 bg-red-50 border border-red-100 p-2.5 rounded-lg">
                    (Note: We can only consider applications from individuals who are over 18 years of age or older)
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 font-mono font-bold text-xs my-2">
                  <div className="flex flex-col gap-1.5 text-center">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider font-sans">Day</label>
                    <input
                      type="text"
                      name="dobDay"
                      value={formData.dobDay}
                      onChange={handleInput}
                      placeholder="16"
                      maxLength={2}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-3 py-3.5 text-center text-sm focus:outline-none transition font-black text-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 text-center">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider font-sans">Month</label>
                    <input
                      type="text"
                      name="dobMonth"
                      value={formData.dobMonth}
                      onChange={handleInput}
                      placeholder="09"
                      maxLength={2}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-3 py-3.5 text-center text-sm focus:outline-none transition font-black text-slate-800"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5 text-center">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider font-sans">Year</label>
                    <input
                      type="text"
                      name="dobYear"
                      value={formData.dobYear}
                      onChange={handleInput}
                      placeholder="1995"
                      maxLength={4}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-3 py-3.5 text-center text-sm focus:outline-none transition font-black text-slate-800"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(6)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 8: RESIDENTIAL ADDRESS */}
            {wizardStep === 8 && (
              <motion.div
                key="step-8"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Residential Address
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    For regulatory purposes, please confirm your current residential address. (Note: Post Office boxes cannot be accepted as residential address)
                  </p>
                </div>

                <div className="flex flex-col gap-4 font-bold text-xs">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Address Line 1 *</label>
                    <input
                      type="text"
                      name="addressLine1"
                      value={formData.addressLine1}
                      onChange={handleInput}
                      placeholder="Street name and house number"
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Address Line 2 (optional)</label>
                    <input
                      type="text"
                      name="addressLine2"
                      value={formData.addressLine2}
                      onChange={handleInput}
                      placeholder="Apartment, suite, unit, etc."
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">City or Province (optional) *</label>
                    <input
                      type="text"
                      name="city"
                      value={formData.city}
                      onChange={handleInput}
                      placeholder="Enter city"
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Postcode (optional)</label>
                    <input
                      type="text"
                      name="postcode"
                      value={formData.postcode}
                      onChange={handleInput}
                      placeholder="e.g. 100001"
                      className="bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner font-semibold"
                    />
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(7)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 9: EMPLOYMENT STATUS */}
            {wizardStep === 9 && (
              <motion.div
                key="step-9"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Employment
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    Before you start trading, we need to understand your employment status.
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 my-2">
                  {[
                    'Full Time',
                    'Part Time',
                    'Self Employed',
                    'Retired',
                    'Unemployed',
                    'Student'
                  ].map((emp) => {
                    const isSelected = formData.employment === emp;
                    return (
                      <div
                        key={emp}
                        onClick={() => setFormData(prev => ({ ...prev, employment: emp }))}
                        className={`border rounded-2xl p-4 flex items-center justify-between cursor-pointer transition bg-white shadow-xs ${
                          isSelected 
                            ? 'bg-white border-[#E3000F] ring-2 ring-[#E3000F]/25' 
                            : 'bg-white border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <span className="text-sm font-semibold text-slate-900">{emp}</span>
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center border transition ${
                          isSelected ? 'bg-[#E3000F] border-[#E3000F] text-white' : 'border-slate-300'
                        }`}>
                          {isSelected && <div className="w-2 h-2 rounded-full bg-white"></div>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(8)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 10: FINANCES */}
            {wizardStep === 10 && (
              <motion.div
                key="step-10"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Finances
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    We understand this is personal, but to adhere to financial regulations, we kindly need to ask about your income
                  </p>
                </div>

                <div className="flex flex-col gap-4 font-bold text-xs my-2">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Average Annual Income *</label>
                    <select
                      name="avgIncome"
                      value={formData.avgIncome}
                      onChange={handleInput}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3.5 text-xs text-slate-800 focus:outline-none transition font-extrabold cursor-pointer"
                    >
                      <option value="">Please select range</option>
                      <option value="Under USD 30,000">Under USD 30,000</option>
                      <option value="USD 30,001 - USD 75,000">USD 30,001 - USD 75,000</option>
                      <option value="USD 75,001 - USD 150,000">USD 75,001 - USD 150,000</option>
                      <option value="Over USD 150,000">Over USD 150,000</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Approx Value of Savings/Investments *</label>
                    <select
                      name="savingsValue"
                      value={formData.savingsValue}
                      onChange={handleInput}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3.5 text-xs text-slate-800 focus:outline-none transition font-extrabold cursor-pointer"
                    >
                      <option value="">Please select range</option>
                      <option value="Under USD 60,000">Under USD 60,000</option>
                      <option value="USD 60,001 - USD 200,000">USD 60,001 - USD 200,000</option>
                      <option value="USD 200,001 - USD 500,000">USD 200,001 - USD 500,000</option>
                      <option value="Over USD 500,000">Over USD 500,000</option>
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(9)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 11: SOURCE OF FUNDS */}
            {wizardStep === 11 && (
              <motion.div
                key="step-11"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Source of Funds
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    We understand this is personal, but to adhere to financial regulations, we kindly need to ask about your income
                  </p>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">What is your main source of funds?</p>
                </div>

                <div className="flex flex-col gap-2.5 my-2">
                  {[
                    'Borrowing',
                    'Savings',
                    'Income',
                    'Inheritance'
                  ].map((fund) => {
                    const isChecked = formData.sourceFunds.includes(fund);
                    return (
                      <div
                        key={fund}
                        onClick={() => handleSourceFundsToggle(fund)}
                        className={`border rounded-2xl p-4 flex items-center justify-between cursor-pointer transition bg-white shadow-xs ${
                          isChecked 
                            ? 'bg-white border-[#E3000F] ring-2 ring-[#E3000F]/25' 
                            : 'bg-white border-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <span className="text-sm font-semibold text-slate-900">{fund}</span>
                        <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition ${
                          isChecked ? 'bg-[#E3000F] border-[#E3000F] text-white' : 'border-slate-300'
                        }`}>
                          {isChecked && <Check className="w-3.5 h-3.5 stroke-[4]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(10)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 12: SET PLATFORM & ACCOUNT TYPE */}
            {wizardStep === 12 && (
              <motion.div
                key="step-12"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-4 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Set-up your new account
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1">Choose your platform and account type.</p>
                </div>

                <div className="flex flex-col gap-3 font-bold text-xs">
                  {/* Platform Choice */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Trading Platform</label>
                    <div className="grid grid-cols-2 gap-3">
                      <div
                        onClick={() => setFormData(prev => ({ ...prev, tradingPlatform: 'MT5' }))}
                        className={`p-3.5 rounded-xl border-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition text-center relative ${
                          formData.tradingPlatform === 'MT5' 
                            ? 'border-[#E3000F] bg-red-50/10' 
                            : 'border-slate-200 bg-white hover:border-slate-350'
                        }`}
                      >
                        <span className="text-[#E3000F] text-sm font-black tracking-tighter">MT5</span>
                        <span className="text-[9px] text-slate-400 font-bold uppercase">MetaTrader 5</span>
                        {formData.tradingPlatform === 'MT5' && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-[#E3000F] rounded-full flex items-center justify-center text-white text-[9px]">✓</span>
                        )}
                      </div>

                      <div
                        onClick={() => setFormData(prev => ({ ...prev, tradingPlatform: 'MT4' }))}
                        className={`p-3.5 rounded-xl border-2 flex flex-col items-center justify-center gap-1 cursor-pointer transition text-center relative ${
                          formData.tradingPlatform === 'MT4' 
                            ? 'border-[#E3000F] bg-red-50/10' 
                            : 'border-slate-200 bg-white hover:border-slate-350'
                        }`}
                      >
                        <span className="text-[#E3000F] text-sm font-black tracking-tighter">MT4</span>
                        <span className="text-[9px] text-slate-400 font-bold uppercase">MetaTrader 4</span>
                        {formData.tradingPlatform === 'MT4' && (
                          <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-[#E3000F] rounded-full flex items-center justify-center text-white text-[9px]">✓</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] font-semibold text-slate-500">You can open one account per platform.</p>

                  {/* Account Type Card */}
                  <div className="flex flex-col gap-1.5 mt-1">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Account Type</label>
                    
                    <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 flex flex-col gap-3">
                      <div className="flex gap-2">
                        {['Standard', 'Pro', 'USD Cent'].map((type) => (
                          <button
                            key={type}
                            onClick={() => setFormData(prev => ({ ...prev, accountType: type }))}
                            className={`flex-1 py-2 text-[10px] font-semibold tracking-wider rounded-lg transition border cursor-pointer ${
                              formData.accountType === type
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {type}
                          </button>
                        ))}
                      </div>

                      {/* Dynamic parameters details display inside Standard/Pro/USD Cent selection */}
                      <div className="bg-white border border-slate-150 p-3.5 rounded-xl flex flex-col gap-2 text-[10px] font-bold text-slate-500">
                        {formData.accountType === 'Standard' && (
                          <>
                            <div className="text-slate-800 font-semibold tracking-wider flex items-center gap-1.5">
                              Standard <span className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-[8px] tracking-widest font-semibold">Popular</span>
                            </div>
                            <p className="text-slate-400 text-[9px] font-semibold">Perfect for retail investors. Low spreads without commissions.</p>
                            <div className="grid grid-cols-2 gap-2 mt-1 pt-1.5 border-t border-slate-100 font-mono">
                              <div>Spread: <span className="font-extrabold text-slate-800">Variable — see live spreads</span></div>
                              <div>Commission: <span className="font-extrabold text-slate-800">Per broker terms</span></div>
                              <div>Min Trade: <span className="font-extrabold text-slate-800">0.01 Lot</span></div>
                              <div>Min Deposit: <span className="font-extrabold text-slate-800">No Minimum</span></div>
                            </div>
                          </>
                        )}
                        {formData.accountType === 'Pro' && (
                          <>
                            <div className="text-slate-800 font-semibold tracking-wider flex items-center gap-1.5">
                              Pro ECN <span className="bg-red-100 text-[#E3000F] px-1.5 py-0.5 rounded text-[8px] tracking-widest font-semibold">Low Spreads</span>
                            </div>
                            <p className="text-slate-400 text-[9px] font-semibold">Preferential raw market feeds. Ideal for wholesale scaling.</p>
                            <div className="grid grid-cols-2 gap-2 mt-1 pt-1.5 border-t border-slate-100 font-mono">
                              <div>Spread: <span className="font-extrabold text-slate-800">Variable — see live spreads</span></div>
                              <div>Commission: <span className="font-extrabold text-slate-800">Per broker terms</span></div>
                              <div>Min Trade: <span className="font-extrabold text-slate-800">0.01 Lot</span></div>
                              <div>Min Deposit: <span className="font-extrabold text-slate-800">No Minimum</span></div>
                            </div>
                          </>
                        )}
                        {formData.accountType === 'USD Cent' && (
                          <>
                            <div className="text-slate-800 font-semibold tracking-wider flex items-center gap-1.5">
                              Cent Account <span className="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded text-[8px] tracking-widest font-semibold">Micro Sizing</span>
                            </div>
                            <p className="text-slate-400 text-[9px] font-semibold">Excellent for testing strategies under lower notional limits.</p>
                            <div className="grid grid-cols-2 gap-2 mt-1 pt-1.5 border-t border-slate-100 font-mono">
                              <div>Spread: <span className="font-extrabold text-slate-800">Variable — see live spreads</span></div>
                              <div>Commission: <span className="font-extrabold text-slate-800">Per broker terms</span></div>
                              <div>Min Trade: <span className="font-extrabold text-slate-800">0.01 Cent Lot</span></div>
                              <div>Min Deposit: <span className="font-extrabold text-slate-800">No Minimum</span></div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Join Axi Select toggle - custom styled as in the screenshot */}
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between shadow-md relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-[#E3000F]/10 rounded-full blur-xl pointer-events-none"></div>
                    <div className="flex flex-col gap-1 pr-6 z-10">
                      <div className="text-white font-black text-xs uppercase tracking-wider flex items-center gap-1">
                        axi <span className="text-[#E3000F] font-black">SELECT</span>
                      </div>
                      <p className="text-slate-400 text-[9px] font-semibold leading-relaxed">
                        Add an MT5 Axi Select account to join our free capital allocation programme. <span className="text-[#E3000F] underline cursor-pointer">Learn More</span>
                      </p>
                    </div>
                    {/* Toggle Switch */}
                    <div 
                      onClick={() => setFormData(prev => ({ ...prev, joinAxiSelect: !prev.joinAxiSelect }))}
                      className={`w-12 h-6 rounded-full p-0.5 transition cursor-pointer flex items-center shrink-0 ${
                        formData.joinAxiSelect ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                      }`}
                    >
                      <motion.div layout className="w-5 h-5 bg-white rounded-full shadow-md"></motion.div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(11)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
                  >
                    Create Account <ChevronRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 13: PASSWORD FOR TRADING ACCOUNT */}
            {wizardStep === 13 && (
              <motion.div
                key="step-13"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Set a password
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1 leading-normal">
                    You are setting a password for both your trading account AND your Axi Select account. You can change them later.
                  </p>
                </div>

                <div className="flex flex-col gap-4 font-bold text-xs relative my-1">
                  <div className="flex flex-col gap-1.5 relative">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Trading Terminal Password *</label>
                    <div className="relative">
                      <input
                        type={showTradingPassword ? 'text' : 'password'}
                        name="tradingPassword"
                        value={formData.tradingPassword}
                        onChange={handleInput}
                        placeholder="Configure master MT4/MT5 password"
                        className="w-full bg-slate-50 border border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3 text-slate-800 focus:outline-none transition shadow-inner pr-12 font-mono font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => setShowTradingPassword(!showTradingPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition"
                      >
                        {showTradingPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {/* Requirements checklist exactly styled as in screenshot */}
                    <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-2 mt-2 font-sans font-semibold text-xs text-slate-600 shadow-inner">
                      <span className="text-[10px] uppercase font-black text-slate-400 tracking-wider mb-1">Your password must contain:</span>
                      
                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${tradingPasswordRules.lengthMin ? 'bg-emerald-500' : 'bg-slate-100 border border-slate-300'}`}>
                          {tradingPasswordRules.lengthMin && <Check className="w-2.5 h-2.5 stroke-[4]" />}
                        </div>
                        <span className={tradingPasswordRules.lengthMin ? 'text-emerald-600' : 'text-slate-500'}>At least 8 characters</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${tradingPasswordRules.lengthMax ? 'bg-emerald-500' : 'bg-slate-100 border border-slate-300'}`}>
                          {tradingPasswordRules.lengthMax && <Check className="w-2.5 h-2.5 stroke-[4]" />}
                        </div>
                        <span className={tradingPasswordRules.lengthMax ? 'text-emerald-600' : 'text-slate-500'}>Not longer than 15 characters</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${tradingPasswordRules.hasLower ? 'bg-emerald-500' : 'bg-slate-100 border border-slate-300'}`}>
                          {tradingPasswordRules.hasLower && <Check className="w-2.5 h-2.5 stroke-[4]" />}
                        </div>
                        <span className={tradingPasswordRules.hasLower ? 'text-emerald-600' : 'text-slate-500'}>Lower case letters (a-z)</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${tradingPasswordRules.hasUpper ? 'bg-emerald-500' : 'bg-slate-100 border border-slate-300'}`}>
                          {tradingPasswordRules.hasUpper && <Check className="w-2.5 h-2.5 stroke-[4]" />}
                        </div>
                        <span className={tradingPasswordRules.hasUpper ? 'text-emerald-600' : 'text-slate-500'}>Upper case letters (A-Z)</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${tradingPasswordRules.hasNumber ? 'bg-emerald-500' : 'bg-slate-100 border border-slate-300'}`}>
                          {tradingPasswordRules.hasNumber && <Check className="w-2.5 h-2.5 stroke-[4]" />}
                        </div>
                        <span className={tradingPasswordRules.hasNumber ? 'text-emerald-600' : 'text-slate-500'}>Numbers (0-9)</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${tradingPasswordRules.hasSpecial ? 'bg-emerald-500' : 'bg-slate-100 border border-slate-300'}`}>
                          {tradingPasswordRules.hasSpecial && <Check className="w-2.5 h-2.5 stroke-[4]" />}
                        </div>
                        <span className={tradingPasswordRules.hasSpecial ? 'text-emerald-600' : 'text-slate-500'}>Special characters (# % @ ! etc.)</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setWizardStep(12)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1"
                  >
                    Continue <ArrowRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 14: CURRENCY AND LEVERAGE CONFIGURATION */}
            {wizardStep === 14 && (
              <motion.div
                key="step-14"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-5 text-left"
              >
                <div>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight">
                    Set up your account
                  </h2>
                  <p className="text-slate-450 text-[11px] font-semibold mt-1">Customise your MetaTrader account settings.</p>
                </div>

                <div className="flex flex-col gap-4 font-bold text-xs my-2">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Account currency</label>
                    <select
                      name="currency"
                      value={formData.currency}
                      onChange={handleInput}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3.5 text-xs text-slate-800 focus:outline-none transition font-extrabold cursor-pointer font-mono"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="NGN">NGN (₦)</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-semibold text-slate-400 tracking-wider">Leverage</label>
                    <select
                      name="leverage"
                      value={formData.leverage}
                      onChange={handleInput}
                      className="bg-slate-50 border-2 border-slate-200 focus:border-[#E3000F] focus:bg-white rounded-xl px-4 py-3.5 text-xs text-slate-800 focus:outline-none transition font-extrabold cursor-pointer font-mono"
                    >
                      <option value="1:100">1:100 (Conservative)</option>
                      <option value="1:500">1:500 (STP Standard)</option>
                    </select>
                  </div>

                  <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">Higher leverage increases both profit potential and loss risk. Available leverage depends on your account approval.</p>

                  {formData.joinAxiSelect && (
                    <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">
                      Please note, if you join Axi Select, your MT5 account currency will default to USD.
                    </p>
                  )}
                </div>

                <div className="flex gap-3 pt-4 border-t border-slate-100">
                  <button
                    disabled={submitting}
                    onClick={() => setWizardStep(13)}
                    className="flex-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    disabled={submitting}
                    onClick={validateAndNext}
                    className="flex-1 auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-sm flex items-center justify-center gap-1.5"
                  >
                    {submitting ? 'Submitting…' : 'Submit application'} <ChevronRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* STEP 15: TWO-FACTOR ENROLMENT */}
            {wizardStep === 15 && (
              <motion.div key="step-15-mfa" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="space-y-5">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#E3000F] mb-2">Step 15 · Security</p>
                  <h2 className="text-[1.35rem] font-medium text-slate-900 tracking-tight leading-tight">
                    Protect your account with two-factor authentication
                  </h2>
                  <p className="text-slate-500 text-xs font-semibold mt-2 leading-relaxed">
                    Axi will ask for a 6-digit code from your authenticator app whenever you sign in.
                    This is the single most effective protection against a stolen password.
                  </p>
                </div>

                {mfaRecovery ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-xs font-black uppercase tracking-wider text-emerald-700">Two-factor is on</p>
                      <p className="text-[11px] font-semibold text-emerald-800 mt-1">Save these recovery codes now. Each works once, and they will not be shown again.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {mfaRecovery.map(code => (
                        <code key={code} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-mono font-bold text-slate-700">{code}</code>
                      ))}
                    </div>
                    <button
                      onClick={() => { setMfaRecovery(null); setWizardStep(16); }}
                      className="w-full auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider"
                    >
                      I have saved my codes
                    </button>
                  </div>
                ) : !mfaQr ? (
                  <div className="space-y-3">
                    <button
                      disabled={mfaBusy}
                      onClick={async () => {
                        setMfaBusy(true);
                        try {
                          const res = await fetch('/api/auth/mfa/enroll', { method: 'POST', credentials: 'include' });
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok || !data.success) throw new Error(data.error || 'Enrolment could not be started.');
                          setMfaQr({ secret: data.secret, qrDataUrl: data.qrDataUrl });
                        } catch (err: any) {
                          showToast(err?.message || 'Enrolment could not be started.', 'error');
                        } finally { setMfaBusy(false); }
                      }}
                      className="w-full auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" /> {mfaBusy ? 'Starting…' : 'Set up authenticator app'}
                    </button>
                    <button onClick={() => setWizardStep(16)} className="w-full bg-white border border-slate-200 text-slate-600 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider">
                      Skip for now
                    </button>
                    <p className="text-[10px] text-slate-400 font-semibold text-center leading-relaxed">
                      You can enable two-factor later from your account security settings.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
                      <img src={mfaQr.qrDataUrl} alt="QR code for authenticator app enrolment" width={180} height={180} className="rounded-lg" />
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Or enter this key manually</p>
                      <code className="select-all break-all rounded-lg bg-slate-50 px-3 py-2 text-[11px] font-mono font-bold text-slate-700">{mfaQr.secret}</code>
                    </div>
                    <div>
                      <label htmlFor="mfa-code" className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-2">Enter the 6-digit code</label>
                      <input
                        id="mfa-code"
                        value={mfaCodeInput}
                        onChange={e => setMfaCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="123456"
                        className="w-full rounded-xl border border-slate-200 px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.4em] focus:border-[#E3000F] outline-none"
                      />
                    </div>
                    <button
                      disabled={mfaBusy || mfaCodeInput.length !== 6}
                      onClick={async () => {
                        setMfaBusy(true);
                        try {
                          const res = await fetch('/api/auth/mfa/confirm', {
                            method: 'POST', credentials: 'include',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ code: mfaCodeInput }),
                          });
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok || !data.success) throw new Error(data.error || 'That code could not be verified.');
                          setMfaRecovery(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
                          showToast('Two-factor authentication enabled.', 'success');
                        } catch (err: any) {
                          showToast(err?.message || 'That code could not be verified.', 'error');
                        } finally { setMfaBusy(false); }
                      }}
                      className="w-full auth-primary font-black text-xs py-3.5 rounded-xl uppercase tracking-wider disabled:opacity-50"
                    >
                      {mfaBusy ? 'Verifying…' : 'Verify and enable'}
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 16: PLATFORM EXPLORATION & SUCCESS WELCOME */}
            {wizardStep === 16 && (
              <motion.div
                key="step-15"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex flex-col items-center text-center py-4"
              >
                <div className="relative mb-6">
                  <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-500 flex items-center justify-center">
                    <CheckCircle2 className="w-10 h-10 stroke-[2.5]" />
                  </div>
                  <span className="absolute -bottom-1 -right-1 bg-emerald-500 text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black border border-white">✓</span>
                </div>

                <h2 className="text-[1.5rem] font-medium text-slate-900 tracking-tight leading-tight mb-2">
                  Application submitted — provisioning pending
                </h2>
                
                <p className="text-slate-500 text-xs font-semibold max-w-sm mb-6">
                  Your identity has been registered. Complete KYC and wait for compliance review before live trading credentials are issued.
                </p>

                <div className="w-full flex flex-col gap-3 max-w-xs mb-8">
                  <button
                    onClick={requestVerification}
                    disabled={resendingVerification}
                    className="w-full auth-primary font-black text-xs py-4 rounded-xl uppercase tracking-wider shadow-md cursor-pointer transition-colors"
                  >
                    {resendingVerification ? 'Requesting…' : 'Resend verification email'}
                  </button>
                  
                  <button
                    onClick={() => {
                      showToast('Live trading access is available only after verified account provisioning.', 'info');
                      if (setView) setView('dashboard');
                    }}
                    className="w-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-extrabold text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer shadow-xs transition-colors"
                  >
                    Go to Dashboard
                  </button>
                </div>

                {/* Floating 3D Coin elements */}
                <div className="border border-slate-150 rounded-xl p-4 bg-slate-50/60 w-full relative overflow-hidden text-left">
                  <div className="absolute top-0 right-0 w-16 h-16 bg-blue-500/5 rounded-full blur-xl"></div>
                  <span className="text-[9px] font-semibold text-slate-400 tracking-widest block mb-2">Supported Liquidity Assets:</span>
                  <div className="flex flex-wrap gap-2.5">
                    {['BTC', 'ETH', 'SOL', 'XAU', 'EUR', 'GBP'].map((coin) => (
                      <span key={coin} className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[10px] font-black text-slate-700 font-mono flex items-center gap-1 shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#E3000F]"></span> {coin}/USD
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {/* STEP 16: FINAL CREDENTIALS DISPLAY */}

          </AnimatePresence>
        </div>

        {/* Bottom micro-copy safeguards disclosures */}
        <div className="bg-slate-50 border-t border-slate-100 py-4 px-6 text-center text-[10px] text-slate-400 font-semibold tracking-wide">
          Account security, client-money treatment and related protections depend on the contracting entity, jurisdiction and applicable customer agreement.
        </div>

      </div>

      {/* Baseline Comparative account tiers displayed nicely beneath the wizard */}
      <div className="w-full max-w-4xl mt-16 text-center">
        <div className="mb-8">
          <span className="text-[#E3000F] text-xs font-black tracking-widest uppercase bg-red-50 border border-red-100 px-3.5 py-1.5 rounded-full">
            Account Parameters
          </span>
          <h3 className="text-xl md:text-2xl font-black text-slate-900 uppercase tracking-tight mt-2.5">
            Axi STP Liquidity Feed Comparison
          </h3>
          <p className="text-slate-400 text-xs font-semibold max-w-xl mx-auto mt-1">
            Account terms, execution and regulatory protections depend on the product, contracting entity and your jurisdiction. Review the applicable customer agreement and product schedule.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {ACCOUNT_TYPES.map((tier) => {
            const isPro = tier.name === 'Pro Account';
            return (
              <div 
                key={tier.name}
                className={`border rounded-2xl p-6 flex flex-col justify-between bg-white text-left transition-all ${
                  isPro ? 'border-[#E3000F] ring-2 ring-red-50' : 'border-slate-200 shadow-xs'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                    <h4 className="text-sm font-black text-slate-950 uppercase">{tier.name}</h4>
                    <span className="text-[9px] font-black text-[#E3000F] bg-red-50 px-2 py-0.5 rounded border border-red-100 uppercase tracking-wider">
                      {tier.badge}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-400 font-semibold leading-relaxed mb-4">
                    {tier.description}
                  </p>

                  <div className="flex flex-col gap-2.5 text-[10px] font-bold text-slate-500 mb-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span>Spreads from</span>
                      <span className="text-slate-850 font-black font-mono">{tier.spreadsFrom}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span>Commission</span>
                      <span className="text-slate-850 font-black font-mono">{tier.commission}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span>Max Leverage</span>
                      <span className="text-slate-850 font-black font-mono">{tier.maxLeverage}</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span>Min Deposit</span>
                      <span className="text-slate-850 font-black font-mono">{tier.minDeposit}</span>
                    </div>
                    <div className="flex items-center justify-between pb-1.5">
                      <span>Order Execution</span>
                      <span className="text-slate-700">{tier.orderExecution}</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setWizardStep(2);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`w-full py-3 text-[10px] font-semibold tracking-wider rounded-xl cursor-pointer transition ${
                    isPro 
                      ? 'bg-[#E3000F] hover:bg-red-700 text-white shadow-sm shadow-red-200' 
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  Choose {tier.name.split(' ')[0]}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {navigate && (
        <div className="w-full max-w-4xl mt-12">
          <p className="home-kicker text-center"><span aria-hidden="true">/// </span>MORE ACCOUNT OPTIONS</p>
          <div className="section-link-grid">
            {[
              { title: 'Islamic account', sub: 'Swap-free', path: '/accounts/islamic-account' },
              { title: 'Demo account', sub: 'No risk', path: '/demo-account' },
              { title: 'Platform guides', sub: 'MT4, MT5, Web', path: '/platforms/metatrader-4' },
              { title: 'Trading fees', sub: 'Costs', path: '/fees' },
            ].map(tile => (
              <a
                key={tile.path}
                className="section-link-tile reference-cut"
                data-spa="true"
                href={tile.path}
                onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  if (tile.path === '/fees') setView?.('fees');
                  else navigate(tile.path);
                }}
              >
                <span className="section-link-tile-title">{tile.title}</span>
                <span className="section-link-tile-sub">{tile.sub}</span>
              </a>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
