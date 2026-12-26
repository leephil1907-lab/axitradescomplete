import { authHeaders } from '../utils/authHeaders';

const authenticatedFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const headers = await authHeaders(init.headers ? Object.fromEntries(new Headers(init.headers).entries()) : {});
  return fetch(input, { ...init, credentials: 'include', headers });
};
import React, { useState, useEffect } from 'react';

async function readApiJson(response: Response) {
  const text = await response.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch {
    const preview = text.replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(`Payment API returned an invalid response (HTTP ${response.status})${preview ? ': ' + preview : '.'}`);
  }
  if (!data || typeof data !== 'object') {
    throw new Error(`Payment API returned an unexpected response (HTTP ${response.status}).`);
  }
  return data;
}
import { 
  CreditCard,
  ArrowDownRight, 
  ArrowUpRight, 
  Clock, 
  CheckCircle2, 
  Copy, 
  Check, 
  ExternalLink, 
  AlertCircle, 
  RefreshCw, 
  Building2, 
  Wallet, 
  DollarSign, 
  Plus, 
  Trash2, 
  Upload, 
  Info,
  Layers,
  ChevronRight,
  Sparkles,
  FileCheck,
  Send,
  X,
  Globe,
  SlidersHorizontal,
  Coins
} from 'lucide-react';
import { ViewType, DisplayCurrency } from '../types';
import CurrencySelector from './CurrencySelector';
import { copyToClipboard } from '../utils/copy';
import { defaultCryptoWallets, defaultBankSettings, defaultPaymentMethods, subscribePaymentConfig, CentralPaymentConfig } from '../services/paymentConfigService';
import { catalogEntry } from '../data/paymentCatalog';
import {
  resolveCryptoAsset,
  cryptoAssetTitle,
  cryptoTransferTitle,
  cryptoSendOnly,
  displayCryptoNetwork,
  CRYPTO_FALLBACK_ICON,
  type ResolvedCryptoAsset,
} from '../data/cryptoAssets';
import { safeStorage } from '../utils/storage';

export function PaymentMethodBrandIcon({ id, className = "w-6 h-6" }: { id: string; className?: string }) {
  /*
   * A catalogue method carries the actual brand asset Axi serves for that
   * method (an SVG/PNG under /payment-methods), and every recognised coin
   * carries its own ticker mark under /crypto-icons (BTC, USDT, SOL…). Those
   * are the marks customers see, so they win over the hand-drawn fallbacks
   * below whenever a path is supplied. The switch stays for legacy ids and for
   * the coin marks that are not in the catalogue.
   */
  if (typeof id === 'string' && (id.startsWith('/payment-methods/') || id.startsWith('/crypto-icons/'))) {
    return (
      <span className={`inline-flex items-center justify-center ${className}`} aria-hidden="true">
        <img src={id} alt="" className="h-full w-full object-contain" loading="lazy" decoding="async" />
      </span>
    );
  }
  switch (id) {
    case 'visa':
    case 'card':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#0E4595"/>
          <path d="M13.52 16.32L15.34 7.68H18.2L16.38 16.32H13.52ZM23.86 7.92C23.3 7.7 22.42 7.5 21.36 7.5C18.66 7.5 16.76 8.94 16.74 10.98C16.72 12.5 18.08 13.34 19.12 13.86C20.18 14.38 20.54 14.72 20.54 15.18C20.52 15.88 19.68 16.18 18.9 16.18C17.58 16.18 16.82 15.8 16.22 15.52L15.68 18.06C16.38 18.38 17.68 18.66 19.04 18.66C21.9 18.66 23.76 17.24 23.78 15.04C23.8 13.26 22.72 12.38 21.08 11.58C20.08 11.08 19.48 10.74 19.48 10.2C19.5 9.72 20.04 9.22 21.14 9.22C22.04 9.2 22.68 9.4 23.18 9.62L23.86 7.92ZM29.28 7.68H27.06C26.36 7.68 25.84 7.88 25.56 8.52L21.84 16.32H24.84L25.44 14.68H29.12L29.46 16.32H32.1L29.28 7.68ZM26.26 12.44L27.52 9.02L28.26 12.44H26.26ZM11.88 7.68L9.08 13.58L8.78 12.04C8.28 10.34 6.78 8.44 5.06 7.68L11.88 7.68Z" fill="white"/>
        </svg>
      );
    case 'mastercard':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#141824"/>
          <circle cx="13" cy="12" r="7" fill="#EB001B"/>
          <circle cx="23" cy="12" r="7" fill="#F79E1B"/>
          <path d="M18 6.9A6.97 6.97 0 0 0 15.5 12A6.97 6.97 0 0 0 18 17.1A6.97 6.97 0 0 0 20.5 12A6.97 6.97 0 0 0 18 6.9Z" fill="#FF5F00"/>
        </svg>
      );
    case 'paypal':
      return (
        <svg className={className} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="PayPal" role="img">
          <circle cx="24" cy="24" r="23" fill="white" stroke="#D7DEE8"/>
          <path d="M17 35 20.8 12h8.7c5.6 0 8.7 2.7 7.7 7.1-.9 4.6-4.2 6.8-9.3 6.8h-3.4L23 35H17Z" fill="#003087"/>
          <path d="m22 31.5 1.5-8.7h4.5c4.8 0 7.7-2.1 8.6-5.7.2.6.2 1.3 0 2.1-.9 4.6-4.2 6.8-9.3 6.8h-3.4l-1 5.5H22Z" fill="#009CDE"/>
        </svg>
      );
    case 'skrill':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#811243"/>
          <text x="18" y="16" fill="white" fontSize="11" fontWeight="900" fontFamily="Axi Saans, sans-serif" textAnchor="middle">SKRILL</text>
        </svg>
      );
    case 'neteller':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#86B817"/>
          <text x="18" y="16" fill="white" fontSize="9" fontWeight="900" fontFamily="Axi Saans, sans-serif" textAnchor="middle">NETELLER</text>
        </svg>
      );
    case 'perfectmoney':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#ED1C24"/>
          <text x="18" y="16" fill="white" fontSize="13" fontWeight="900" fontFamily="Axi Saans, sans-serif" textAnchor="middle">PM</text>
        </svg>
      );
    case 'astropay':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#E62529"/>
          <text x="18" y="15" fill="white" fontSize="8" fontWeight="900" fontFamily="Axi Saans, sans-serif" textAnchor="middle">ASTROPAY</text>
        </svg>
      );
    case 'bank':
    case 'bank_wire':
    case 'bank_instant':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#1E293B"/>
          <path d="M18 5L9 9v2h18V9L18 5zM11 12v6h2v-6h-2zm5 0v6h2v-6h-2zm5 0v6h2v-6h-2zM9 19v2h18v-2H9z" fill="#F8FAFC"/>
        </svg>
      );
    case 'btc':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#F7931A"/>
          <path d="M21.5 11.2c.4-.3.6-.8.6-1.5 0-1.4-1.1-2.2-2.8-2.2H14v9h5.6c1.8 0 3.1-.9 3.1-2.4 0-.9-.4-1.6-1.2-1.9zm-4.9-2.1h2.3c.8 0 1.3.3 1.3 1 0 .6-.5 1-1.3 1h-2.3V9.1zm2.7 5.4h-2.7v-2.2h2.7c.9 0 1.5.4 1.5 1.1 0 .7-.6 1.1-1.5 1.1z" fill="white"/>
        </svg>
      );
    case 'eth':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#627EEA"/>
          <path d="M18 4l-5 8.5L18 15l5-2.5L18 4zm0 12l-5-2.5L18 20l5-6.5L18 16z" fill="white" fillOpacity="0.9"/>
        </svg>
      );
    case 'usdt':
    case 'usdt_trc20':
    case 'usdt_erc20':
    case 'usdt_bep20':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#26A17B"/>
          <path d="M19.8 12.2v-.01c1.8-.1 3.2-.5 3.2-1 0-.6-1.5-1.1-3.4-1.1s-3.4.5-3.4 1.1c0 .5 1.4.9 3.2 1v3.8h.4v-3.8zm-.2-3.1h-4.6V7.5H23v1.6h-4.6v1.4c1.7.1 3 .4 3 .9 0 .6-1.6 1.1-3.6 1.1s-3.6-.5-3.6-1.1c0-.5 1.3-.8 3-1V9.1h-1.6z" fill="white"/>
        </svg>
      );
    case 'usdc':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#2775CA"/>
          <circle cx="18" cy="12" r="7" fill="none" stroke="white" strokeWidth="1.5"/>
          <path d="M18 7.5v9M15.5 10c0-1.1 1.1-1.5 2.5-1.5s2.5.5 2.5 1.5c0 2-5 1.5-5 3.5 0 1.1 1.1 1.5 2.5 1.5s2.5-.4 2.5-1.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      );
    case 'sol':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#030303"/>
          <path d="M11 16.5l2-2h12l-2 2H11zm0-4.5l2-2h12l-2 2H11zm2-4.5h12l-2 2H11l2-2z" fill="#14F195"/>
        </svg>
      );
    case 'bnb':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#F3BA2F"/>
          <path d="M18 7l2.5 2.5-2.5 2.5-2.5-2.5L18 7zm-4.5 4.5l2.5 2.5-2.5 2.5-2.5-2.5 2.5-2.5zm9 0l2.5 2.5-2.5 2.5-2.5-2.5 2.5-2.5zM18 12l2.5 2.5-2.5 2.5-2.5-2.5L18 12z" fill="white"/>
        </svg>
      );
    case 'xrp':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#23292F"/>
          <path d="M13 8l5 5 5-5h2.5l-7.5 7.5L10.5 8H13zm0 8l5-5 5 5h2.5l-7.5-7.5L10.5 16H13z" fill="#FFFFFF"/>
        </svg>
      );
    case 'ton':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#0088CC"/>
          <path d="M11 9.5L18 6l7 3.5-7 11.5L11 9.5zm7 8.5l4.8-8H13.2l4.8 8z" fill="#FFFFFF"/>
        </svg>
      );
    case 'xlm':
      return (
        <svg className={className} viewBox="0 0 36 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="36" height="24" rx="4" fill="#14B6EC"/>
          <path d="M10 14.5l16-7m-16 10l16-7M12 9a6 6 0 1012 6" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      );
    default:
      return (
        <svg className={className} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Payment method" role="img">
          <circle cx="18" cy="18" r="17" fill="white" stroke="#CBD5E1"/>
          <path d="M10 13.5h16M10 18h16M10 22.5h10" stroke="#64748B" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      );
  }
}

export interface UserSavedMethod {
  id: string;
  type: 'card' | 'bank' | 'crypto' | 'ewallet';
  name: string;
  detail: string;
  subDetail?: string;
  brandIcon: string;
  addedAt: string;
}

interface FundsViewProps {
  balance: number;
  setBalance: React.Dispatch<React.SetStateAction<number>>;
  liveBalance: number;
  setLiveBalance: React.Dispatch<React.SetStateAction<number>>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  transactions: any[];
  setTransactions: React.Dispatch<React.SetStateAction<any[]>>;
  addTransaction: (tx: any) => void;
  updateTransactionStatus?: (id: string, status: string) => void;
  setView: (view: ViewType) => void;
  displayCurrency: DisplayCurrency;
  setDisplayCurrency: (c: DisplayCurrency) => void;
  formatCurrency: (amount: number, override?: DisplayCurrency) => string;
  convertFromUSD: (amount: number, target?: DisplayCurrency) => number;
  user?: any;
}

type TabType = 'add_funds' | 'withdraw' | 'history' | 'my_methods';

export default function FundsView({
  balance,
  setBalance,
  liveBalance,
  setLiveBalance,
  showToast,
  transactions,
  setTransactions,
  addTransaction,
  updateTransactionStatus,
  setView,
  displayCurrency,
  setDisplayCurrency,
  formatCurrency,
  convertFromUSD,
  user
}: FundsViewProps) {
  const [activeTab, setActiveTab] = useState<TabType>('add_funds');
  
  // Add Funds State
  const [depositAmount, setDepositAmount] = useState<string>('500');
  const [selectedMethodId, setSelectedMethodId] = useState<string>('stripe_card');
  const [isProcessingDeposit, setIsProcessingDeposit] = useState<boolean>(false);
  const [stripeCustomerEmail, setStripeCustomerEmail] = useState<string>(String(user?.email || ''));
  const [stripePaymentError, setStripePaymentError] = useState<string>('');
  const [stripePaymentType, setStripePaymentType] = useState<'one_time' | 'month' | 'year'>('one_time');
  const [stripePricing, setStripePricing] = useState<{ loaded: boolean; enabled: boolean; minAmountUsd: number; maxAmountUsd: number; monthlyUsd: number | null; annualUsd: number | null }>({ loaded: false, enabled: false, minAmountUsd: 10, maxAmountUsd: 5000, monthlyUsd: null, annualUsd: null });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    /*
     * Polled like the payment-methods list below: a transient failure or an
     * operator switching card payments on must surface/update the card tile
     * without forcing the customer to reload. The first successful answer
     * marks the pricing as loaded, which is what lets the form distinguish
     * "still checking" from "temporarily unavailable".
     */
    const load = async () => {
      try {
        const response = await fetch('/api/service-payments/config', { credentials: 'include', cache: 'no-store' });
        const data = response.ok ? await response.json().catch(() => null) : null;
        if (!cancelled && data) setStripePricing({ loaded: true, enabled: Boolean(data.enabled), minAmountUsd: Number(data.minAmountUsd || 10), maxAmountUsd: Number(data.maxAmountUsd || 5000), monthlyUsd: Number(data.monthlyUsd) > 0 ? Number(data.monthlyUsd) : null, annualUsd: Number(data.annualUsd) > 0 ? Number(data.annualUsd) : null });
      } catch { /* keep the last known pricing; the poll retries */ }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 7000);
    const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
    const onFocus = () => { void load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Transfer Proof Verification State (Real-world transaction requirement)
  const [txHashOrRef, setTxHashOrRef] = useState<string>('');
  const [senderAccountName, setSenderAccountName] = useState<string>('');
  const [proofFile, setProofFile] = useState<string | null>(null);
  const [proofFileName, setProofFileName] = useState<string>('');
  /*
   * Instant-transfer details are issued per customer, so the page has to hold
   * the request state and refresh it while the customer waits. `issued` is set
   * only from the server response, and the server blanks details once expired.
   */
  const [detailRequest, setDetailRequest] = useState<any>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [proofNotes, setProofNotes] = useState<string>('');

  // E-Wallet Specific Form States (Skrill, Neteller, PerfectMoney)
  const [eWalletAccount, setEWalletAccount] = useState<string>('');

  // Withdraw State
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawMethod, setWithdrawMethod] = useState<'bank' | 'crypto' | 'card' | 'skrill' | 'neteller'>('crypto');
  const [withdrawCryptoAsset, setWithdrawCryptoAsset] = useState<string>('usdt_trc20');
  const [withdrawAddress, setWithdrawAddress] = useState<string>('');
  const [withdrawMemo, setWithdrawMemo] = useState<string>('');
  const [withdrawBankName, setWithdrawBankName] = useState<string>('');
  const [withdrawAccountName, setWithdrawAccountName] = useState<string>('');
  const [withdrawAccountNumber, setWithdrawAccountNumber] = useState<string>('');
  const [withdrawSwift, setWithdrawSwift] = useState<string>('');
  const [withdrawEWalletEmail, setWithdrawEWalletEmail] = useState<string>('');
  const [isProcessingWithdraw, setIsProcessingWithdraw] = useState<boolean>(false);

  /*
   * What the server will actually allow for this account.
   *
   * The withdraw form used to look "enabled" for everybody, then fail on submit
   * with KYC_REQUIRED or WITHDRAWALS_DISABLED — the customer filled in a wallet
   * address only to be told they were never eligible. /api/me/capabilities
   * answers the question up front so the screen can say so honestly.
   */
  const [withdrawCapability, setWithdrawCapability] = useState<{
    known: boolean;
    allowed: boolean;
    kycStatus: string;
    riskStatus: string;
    reason: string;
  }>({ known: false, allowed: true, kycStatus: '', riskStatus: '', reason: '' });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/me/capabilities', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) return;
        const data = await readApiJson(res).catch(() => ({} as any));
        const cap = data?.capabilities;
        if (cancelled || !cap) return;
        const kyc = String(cap.kycStatus || '');
        const risk = String(cap.riskStatus || '');
        // A customer with a balance may always *request* a withdrawal — the
        // request waits for an administrator to approve or decline. The only
        // hard blocks are an account-level withdrawal disable or a risk hold.
        // A missing KYC is advisory: it is shown next to the form and passed to
        // the administrator with the request.
        let reason = '';
        if (!cap.withdrawals) reason = 'Withdrawals are disabled for this account. Contact support.';
        else if (risk.toUpperCase() === 'RESTRICTED') reason = 'Withdrawals are paused pending an account review.';
        setWithdrawCapability({
          known: true,
          allowed: !reason,
          kycStatus: kyc,
          riskStatus: risk,
          reason,
        });
      } catch { /* leave the form usable; the server still enforces every gate */ }
    };
    void load();
    return () => { cancelled = true; };
  }, []);


  // History State
  const [historyFilter, setHistoryFilter] = useState<'all' | 'deposit' | 'withdraw'>('all');
  const [historySearch, setHistorySearch] = useState<string>('');

  // User-Managed Saved Payment Methods (Empty by default until the user explicitly adds their own)
  const [userSavedMethods, setUserSavedMethods] = useState<UserSavedMethod[]>(() => {
    const saved = safeStorage.getItem('axi_user_saved_payment_methods');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });

  // Modal to Add Custom Payment Method
  const [isAddMethodModalOpen, setIsAddMethodModalOpen] = useState<boolean>(false);
  const [newMethodType, setNewMethodType] = useState<'card' | 'bank' | 'crypto' | 'ewallet'>('bank');
  const [newMethodName, setNewMethodName] = useState<string>('');
  const [newMethodIdentifier, setNewMethodIdentifier] = useState<string>('');
  const [newMethodNetworkOrBank, setNewMethodNetworkOrBank] = useState<string>('');

  const [paymentConfig, setPaymentConfig] = useState<CentralPaymentConfig>(() => ({
    updatedAt: Date.now(),
    cryptoWallets: {},
    bankSettings: defaultBankSettings,
    paymentMethods: defaultPaymentMethods.map(method => ({ ...method, active: false })),
    autoApproveLimit: 0,
    requireKycForDeposit: true
  }));

  /*
   * Deliberately no subscribePaymentConfig() here.
   *
   * That helper reads the ADMIN payment-methods endpoint. A customer cannot call
   * it, so it always failed and its error path reset every method to
   * active:false -- silently erasing the list /api/payment-methods had just
   * loaded, which is why enabled methods never appeared. Customers read their own
   * endpoint instead, and poll it so an admin change shows up without a reload.
   */

  // AXI_REAL_FUNDING_CONFIG_V1: server-side admin configuration is authoritative for customers.
  useEffect(() => {
    let cancelled = false;
    /*
     * Polled, not fetched once. The requirement is that a method an operator
     * configures appears on this page immediately, so we re-read the same
     * endpoint on a short interval and on tab focus. Nothing is cached in the
     * browser that could outlive an admin disabling a route.
     */
    let timer: number | undefined;
    const load = async () => {
      try {
        const res = await fetch('/api/payment-methods', { cache: 'no-store' });
        const data = await readApiJson(res).catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !Array.isArray(data.methods)) {
          setPaymentConfig(current => ({
            ...current, cryptoWallets: {}, bankSettings: defaultBankSettings,
            paymentMethods: current.paymentMethods.map(method => ({ ...method, active: false }))
          }));
          return;
        }
        const methods = data.methods;
        const cryptoMethods = methods.filter((m: any) => m.type === 'crypto' && m.active);
        const crypto = cryptoMethods[0];
        const bank = methods.find((m: any) => m.id === 'bankTransfer');
        const instant = methods.find((m: any) => m.id === 'instantTransfer');
        // Expand the admin "Instant Transfer" container (per-provider Skrill / Neteller /
        // PayPal receiving accounts) into individual customer-facing methods, so every
        // manually-configured receiving account becomes selectable and shows its destination.
        const instantProviderMeta: Record<string, { name: string; icon: string }> = {
          skrill: { name: 'Skrill', icon: 'skrill' },
          neteller: { name: 'Neteller', icon: 'neteller' },
          paypal: { name: 'PayPal', icon: 'paypal' }
        };
        const baseRows = methods.filter((m: any) => String(m.id) !== 'instantTransfer');
        const instantContainer = instant && instant.active === true ? instant : null;
        const sourceMethods = (() => {
          const rows = [...baseRows];
          if (instantContainer && Array.isArray(instantContainer.methods) && instantContainer.methods.length) {
            const existingIds = new Set(rows.filter((r: any) => r.active).map((m: any) => String(m.id)));
            for (const sub of instantContainer.methods) {
              if (!sub || typeof sub !== 'object' || sub.enabled === false) continue;
              const provider = String(sub.provider || '').trim().toLowerCase();
              if (!instantProviderMeta[provider] || existingIds.has(provider)) continue;
              const meta = instantProviderMeta[provider];
              rows.push({
                id: provider, name: meta.name, type: 'wallet',
                account: String(sub.account || sub.email || ''),
                accountName: String(sub.accountName || ''),
                instructions: String(sub.instructions || instantContainer.instructions || ''),
                processingTime: 'Provider confirmation', iconName: meta.icon, active: true,
                minDeposit: Number(instantContainer.minDeposit || 0),
                maxDeposit: Number(instantContainer.maxDeposit || 0),
                feePercent: Number(instantContainer.feePercent || 0)
              });
            }
          }
          return rows;
        })();
        const normalizeCategory = (t: string) => t === 'crypto' ? 'crypto' : t === 'card' ? 'card' : t === 'bank' ? 'bank' : t === 'wallet' ? 'wallet' : 'other';
        const normalizedMethods = sourceMethods.filter((m: any) => m.active).map((m: any) => {
          const det: any = (m.details && typeof m.details === 'object') ? m.details : {};
          const isCrypto = m.type === 'crypto';
          const isEwallet = m.type === 'wallet';
          /*
           * The admin types the coin as free text ("SOLA NA", "BNB CHAIN"…).
           * Every crypto row is resolved to its canonical coin so the customer
           * always sees the real ticker and the coin's own mark — never the
           * raw label and never the generic card glyph.
           */
          const rawNetwork = m.network || det.network || '';
          const coin = isCrypto
            ? resolveCryptoAsset({
                asset: m.ticker || m.asset || det.asset,
                label: m.coinName || m.label || det.label,
                network: rawNetwork,
              })
            : null;
          const assetLabel = coin ? cryptoAssetTitle(coin, rawNetwork) : '';
          const fallbackInstruction = 'Follow the payment instructions shown for this method.';
          const ewalletAccount = isEwallet ? String(det.account || det.email || m.account || m.email || '') : '';
          return {
            id: m.id,
            name: isCrypto && assetLabel ? assetLabel : (m.name || m.id),
            type: m.type, category: normalizeCategory(m.type), currency: m.currency || 'USD', active: true,
            asset: coin ? coin.ticker.toLowerCase() : undefined,
            ticker: coin ? coin.ticker : undefined,
            coinName: coin ? coin.name : undefined,
            minDeposit: Number(m.minDeposit || 0), maxDeposit: Number(m.maxDeposit || 0), feePercent: Number(m.feePercent || 0),
            processingTime: m.processingTime || m.timeToAccount || (isCrypto ? 'Blockchain confirmation' : isEwallet ? 'Provider confirmation' : 'Manual verification'),
            // Brand mark and published limits assigned by the admin catalogue.
            catalogIcon: typeof m.icon === 'string' ? m.icon : undefined,
            timeToAccount: m.timeToAccount, fees: m.fees, currencies: Array.isArray(m.currencies) ? m.currencies : undefined,
            walletAddress: m.walletAddress || det.walletAddress || det.address || m.address,
            walletIdentifier: m.account || m.walletIdentifier || ewalletAccount,
            account: m.account || ewalletAccount,
            accountName: m.accountName || det.accountName,
            bankName: m.bankName, accountNumber: m.accountNumber, swiftBic: m.swiftBic, routingNumber: m.routingNumber, bankAddress: m.bankAddress,
            network: m.network || det.network, memo: m.memo || det.memo,
            instructions: String(m.instructions || det.instructions || (isCrypto && coin
              ? `Send ${cryptoTransferTitle(coin, rawNetwork)} to the displayed receiving wallet, then confirm with the transaction proof below.`
              : fallbackInstruction)),
            iconName: coin ? coin.ticker.toLowerCase() : (m.iconName || m.id)
          };
        });
        const next = { ...paymentConfig, paymentMethods: normalizedMethods, updatedAt: Date.now() } as CentralPaymentConfig;
        // Rebuild wallets from the current server response; never carry forward a cached wallet.
        next.cryptoWallets = {};
        if (cryptoMethods.length) {
          for (let index = 0; index < cryptoMethods.length; index++) {
            const method: any = cryptoMethods[index];
            const d: any = method.details || method;
            const rawNetwork = String(d.network || method.network || '');
            const coin = resolveCryptoAsset({
              asset: method.ticker || d.asset || method.asset,
              label: method.coinName || d.label || method.label,
              network: rawNetwork,
            });
            // Canonical ticker, lowercased — legacy asset checks ('usdt', 'btc'…) rely on it.
            const asset = coin.ticker.toLowerCase();
            const network = rawNetwork;
            const id = String(d.id || method.id || ('crypto-' + asset + '-' + index));
            const entry: any = {
              id, asset, address: String(d.walletAddress || d.address || ''), network,
              memo: d.memo || undefined, active: true,
              label: cryptoAssetTitle(coin, rawNetwork), instructions: String(d.instructions || ''),
              iconName: coin.ticker.toLowerCase()
            };
            if (id) next.cryptoWallets[id] = entry;
            const slugKey = asset + '-' + network.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + String(index);
            next.cryptoWallets[slugKey] = entry;
            if (!next.cryptoWallets[asset]) next.cryptoWallets[asset] = entry;
          }
        }
        if ((bank && bank.active) || (instant && instant.active)) {
          const d = (bank || instant).details || (bank || instant);
          next.bankSettings = { ...defaultBankSettings, bankName: String(d.bankName || ''), accountName: String(d.accountName || ''), accountNumber: String(d.accountNumber || ''), swiftBic: String(d.swiftBic || ''), routingNumber: String(d.routingNumber || ''), bankAddress: String(d.bankAddress || ''), instructions: String(d.instructions || ''), supportEmail: d.supportEmail || 'support@axitrades.com', active: Boolean((bank?.active || instant?.active) && d.bankName && d.accountNumber) };
        } else {
          next.bankSettings = defaultBankSettings;
        }
        setPaymentConfig(next);
      } catch (error) {
        console.warn('[FundsView] server payment configuration unavailable:', error);
        if (!cancelled) setPaymentConfig(current => ({
          ...current, cryptoWallets: {}, bankSettings: defaultBankSettings,
          paymentMethods: current.paymentMethods.map(method => ({ ...method, active: false }))
        }));
      }
    };
    void load();
    /*
     * Tight poll on purpose: an operator saving a wallet address or bank account
     * expects it to appear on the customer's Funds page "immediately". Twenty
     * seconds was too slow to feel that way, and the response is tiny.
     */
    timer = window.setInterval(() => { void load(); }, 7000);
    const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
    const onFocus = () => { void load(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  const cryptoWallets = paymentConfig.cryptoWallets || defaultCryptoWallets;
  const bankSettings = paymentConfig.bankSettings || defaultBankSettings;

  // Keep the selected deposit method valid once the server list arrives.
  useEffect(() => {
    // Card payments are a standalone RECEIVER only (service payments). The
    // tile is always listed so customers can see the card route exists; it
    // is only submittable while the server reports it enabled. It never
    // appears as a way to fund a trading account automatically.
    const availableIds = [
      ...(paymentConfig.paymentMethods || []).filter((m: any) => m && m.active).map((m: any) => String(m.id)),
      'stripe_card',
    ];
    if (availableIds.length && !availableIds.includes(String(selectedMethodId))) {
      setSelectedMethodId(availableIds[0]);
    }
  }, [paymentConfig, selectedMethodId, stripePricing.enabled]);

  const depositPlatform = String((user as any)?.tradingPlatform || 'MT5');
  const depositType = String((user as any)?.accountType || 'Standard');

  const quickAmounts = ['100', '250', '500', '1000', '2500', '5000', '10000'];

  // Only payment methods explicitly configured by the platform are offered.
  // No wallet, bank account, processor or fee is fabricated in the client.
  const depositMethods = [
    ...(paymentConfig.paymentMethods || []).filter((method: any) => method && method.active),
    // Receiver-only card payments. The tile is always shown — it is the
    // operator's chosen card route — but while the server has not enabled
    // it, the tile and form say so honestly instead of hiding the method
    // entirely or pretending a checkout can start.
    {
      id: 'stripe_card', name: 'Stripe Card Payment', category: 'card', type: 'card', iconName: 'stripe', catalogIcon: 'stripe',
      processingTime: stripePricing.enabled ? 'Secure checkout' : 'Temporarily unavailable', feePercent: 0, active: true,
      instructions: 'Pay by card through Stripe. The payment is received separately by AxiTrades and any account credit is made manually by an administrator after confirmation.',
    },
  ].map((method: any) => {
      const isCrypto = method.category === 'crypto' || method.type === 'crypto';
      /*
       * iconId must resolve to a real brand mark. A coin always shows its own
       * ticker logo (/crypto-icons/<ticker>.svg); the generic
       * /payment-methods/crypto.svg is only a fallback for a coin the resolver
       * cannot identify.
       */
      const coin = isCrypto
        ? resolveCryptoAsset({ asset: method.ticker || method.asset, label: method.coinName || method.name, network: method.network })
        : null;
      const catalogIcon = typeof method.catalogIcon === 'string' ? method.catalogIcon : '';
      const cryptoIcon = coin
        ? (coin.known ? coin.icon : (catalogIcon.startsWith('/crypto-icons/') || catalogIcon === CRYPTO_FALLBACK_ICON ? catalogIcon : coin.icon))
        : '';
      return {
        ...method,
        ticker: coin ? coin.ticker : method.ticker,
        coinName: coin ? coin.name : method.coinName,
        iconId: isCrypto
          ? cryptoIcon
          : (catalogIcon || method.iconName || method.id),
        description: method.instructions || catalogEntry(String(method.id))?.blurb || 'Payment method configured by the platform.',
        badge: method.processingTime || 'Configured',
        fee: Number(method.feePercent || 0) > 0 ? `${Number(method.feePercent)}% fee` : 'No fee',
      };
    });

  // Sheet pattern: short Instant / X–Y days pills derived from the configured processing time.
  const processingBadge = (pt?: string) => {
    const text = String(pt || 'Configured').trim();
    if (/instant|immediate|0\s*(?:to|-|–|and)?\s*5\s*min/i.test(text)) {
      return { label: 'Instant', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    }
    const m = text.match(/(\d+)\s*(?:to|-|–|and)\s*(\d+)\s*business/i);
    if (m) return { label: `${m[1]}–${m[2]} days`, cls: 'bg-slate-100 text-slate-600 border-slate-200' };
    return { label: text, cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  };

  const activeMethod = depositMethods.find(m => m.id === selectedMethodId) || depositMethods[0];
  const activeCryptoWallet = cryptoWallets[selectedMethodId]
    || (selectedMethodId === 'usdt_trc20' ? cryptoWallets.usdt : null)
    || (selectedMethodId && cryptoWallets[String(selectedMethodId).toLowerCase()] ? cryptoWallets[String(selectedMethodId).toLowerCase()] : null)
    || (activeMethod && (activeMethod.type === 'crypto' || activeMethod.category === 'crypto') && activeMethod.walletAddress
        ? { id: String(activeMethod.id || ''), asset: String(activeMethod.asset || '').toLowerCase(), address: String(activeMethod.walletAddress), network: String(activeMethod.network || ''), memo: activeMethod.memo || undefined, active: true, label: activeMethod.name || '' } : null);

  // Asset-aware proof copy: server crypto rows are keyed crypto-<asset>-<network>,
  // so hint text is derived from the resolved wallet instead of legacy method ids.
  const cryptoProofMeta = (() => {
    const a = String(activeCryptoWallet?.asset || activeMethod?.asset || '').toLowerCase();
    const n = String(activeCryptoWallet?.network || activeMethod?.network || '').toLowerCase();
    const m = String(selectedMethodId).toLowerCase();
    if (m === 'ton' || a === 'ton') return { label: 'TON Transaction Hash / Message Hash *', hint: 'Paste TON transaction hash or message hash' };
    if (m === 'usdt_trc20' || (a === 'usdt' && (n.includes('trc') || n.includes('tron')))) return { label: 'TRON (TRC20) Transaction ID (TXID) *', hint: 'Paste TRON (TRC20) transaction ID (TXID)' };
    if (m === 'btc' || a === 'btc') return { label: 'Bitcoin Transaction Hash (TXID) *', hint: 'Paste Bitcoin transaction hash (TXID)' };
    if (m === 'eth' || m === 'usdt_erc20' || m === 'usdc' || a === 'eth' || a === 'usdc' || (a === 'usdt' && n.includes('erc'))) return { label: 'Ethereum (ERC20) Transaction Hash (TXID) *', hint: 'Paste Ethereum (ERC20) transaction hash (0x...)' };
    if (a === 'bnb' || n.includes('bsc') || n.includes('smart') || n.includes('bep')) return { label: 'BNB Chain (BEP20) Transaction Hash (TXID) *', hint: 'Paste BNB Chain (BEP20) transaction hash (0x...)' };
    if (m === 'sol' || a === 'sol') return { label: 'Solana Transaction Signature *', hint: 'Paste Solana transaction signature' };
    if (m === 'xrp' || a === 'xrp') return { label: 'XRP Transaction Hash (TXID) *', hint: 'Paste Ripple (XRP) transaction hash' };
    return { label: 'Blockchain Transaction Hash (TXID) / Proof *', hint: 'Paste blockchain transaction hash (TXID)' };
  })();
  /*
   * The precise coin behind the selected wallet: canonical ticker + its own
   * brand mark. The admin's free-text label is only an input to the resolver;
   * the customer always sees "Bitcoin (BTC)" / "Tether (USDT) · TRC20".
   */
  const activeCryptoCoin: ResolvedCryptoAsset = resolveCryptoAsset({
    asset: activeCryptoWallet?.asset || activeMethod?.ticker || activeMethod?.asset,
    label: activeMethod?.coinName || activeCryptoWallet?.label || activeMethod?.name,
    network: activeCryptoWallet?.network || activeMethod?.network,
  });
  const activeCryptoNetwork = String(activeCryptoWallet?.network || activeMethod?.network || '');
  const walletDisplayLabel = activeCryptoCoin.known
    ? cryptoAssetTitle(activeCryptoCoin, activeCryptoNetwork)
    : (activeCryptoWallet?.label
      || (activeCryptoWallet?.asset ? String(activeCryptoWallet.asset).toUpperCase() : '')
      || activeMethod?.name || selectedMethodId);

  // Diagnostic logging: payment configuration can legitimately load asynchronously.
  if (import.meta.env.DEV) console.debug('[FundsView] activeMethod:', activeMethod);

  /** Asks an administrator to issue receiving details for an instant-transfer rail. */
  const requestDepositDetails = async () => {
    if (!selectedMethodId) return;
    setDetailBusy(true);
    try {
      const res = await authenticatedFetch('/api/user/deposit-details/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: selectedMethodId, methodLabel: activeMethod?.name || selectedMethodId }),
      });
      const data = await readApiJson(res).catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'The request could not be sent.');
      setDetailRequest(data.request);
      showToast(
        data.request?.status === 'issued'
          ? 'Your details are ready below.'
          : 'Request sent. Our support team will provide your transfer details shortly.',
        'success',
      );
    } catch (error: any) {
      showToast(error?.message || 'The request could not be sent.', 'error');
    } finally {
      setDetailBusy(false);
    }
  };

  /*
   * While a request is open, poll it. This is why the customer sees details the
   * moment an administrator issues them, without reloading the page.
   */
  useEffect(() => {
    if (!selectedMethodId) return;
    const isInstant = ['skrill', 'neteller', 'paypal'].includes(String(selectedMethodId))
      || activeMethod?.category === 'wallet';
    if (!isInstant) { setDetailRequest(null); return; }
    let cancelled = false;
    const load = async () => {
      try {
        const res = await authenticatedFetch(`/api/user/deposit-details?method=${encodeURIComponent(String(selectedMethodId))}`);
        if (!res.ok) return;
        const data = await readApiJson(res).catch(() => ({}));
        if (!cancelled && data?.success) setDetailRequest(data.request);
      } catch { /* transient; the interval retries */ }
    };
    void load();
    const timer = window.setInterval(() => { void load(); }, 10000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [selectedMethodId, activeMethod?.category]);

  const handleCopy = (text: string, key: string) => {
    copyToClipboard(text);
    setCopiedKey(key);
    showToast('Copied to clipboard!', 'success');
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // The amount field is labelled and prefixed in the selected display currency,
  // so the number typed is already EUR/GBP when the selector is not USD. Divide
  // by the same rate convertFromUSD multiplies by, or a €500 entry was stored and
  // summarised as €460 (parsed as USD, then converted a second time).
  const displayRate = convertFromUSD(1, displayCurrency) || 1;
  const numericDepositUSD = (parseFloat(depositAmount) || 0) / displayRate;
  const depositInSelectedCurrency = convertFromUSD(numericDepositUSD, displayCurrency);

  // File upload handler for payment receipt/proof
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.type)) {
        showToast('Upload a PNG, JPG, WEBP or PDF payment receipt.', 'error');
        e.target.value = '';
        return;
      }
      if (file.size > 60 * 1024) {
        showToast('Payment evidence must be 60 KB or smaller so it can be safely attached to the verification request.', 'error');
        e.target.value = '';
        return;
      }
      setProofFileName(file.name);
      const reader = new FileReader();
      reader.onload = () => {
        setProofFile(reader.result as string);
        showToast(`Payment receipt attached: ${file.name}`, 'success');
      };
      reader.readAsDataURL(file);
    }
  };

  // Real-world Transfer Confirmation Handler with Mandatory Validation
  const handleTransferCompletionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Your secure account session has expired. Sign in again to continue.', 'error');
      return;
    }
    const amountNum = numericDepositUSD;
    if (!Number.isFinite(amountNum) || amountNum < 1) {
      showToast('Please specify a valid deposit amount.', 'error');
      return;
    }
    if (!txHashOrRef.trim() && !senderAccountName.trim()) {
      showToast('Enter the bank transfer reference or sender account name. A receipt filename alone is not sufficient for verification.', 'error');
      return;
    }

    setIsProcessingDeposit(true);
    const methodName = activeMethod?.name || selectedMethodId;
    const newTx: any = {
      type: 'Deposit',
      amount: amountNum,
      date: new Date().toISOString(),
      status: 'Pending verification',
      method: methodName,
      network: activeCryptoWallet?.network || activeMethod?.name || selectedMethodId,
      recipient: activeCryptoWallet?.address || bankSettings.accountNumber,
      txHash: txHashOrRef.trim(),
      senderName: senderAccountName.trim(),
      notes: proofNotes.trim() || undefined
    };
    try {
      const response = await authenticatedFetch('/api/funding/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountNum,
          currency: 'USD',
          method: methodName,
          methodId: selectedMethodId,
          externalReference: txHashOrRef.trim(),
          proofDetails: {
            transactionReference: txHashOrRef.trim(),
            senderName: senderAccountName.trim(),
            notes: proofNotes.trim(),
            receiptFileName: proofFileName,
            receiptDataUrl: proofFile || undefined,
            network: activeCryptoWallet?.network || '',
            recipient: activeCryptoWallet?.address || bankSettings.accountNumber || ''
          }
        })
      });
      const data = await readApiJson(response);
      if (!response.ok || !data.success || !data.funding?.id) throw new Error(data.error || 'Deposit request could not be submitted.');
      newTx.id = data.funding.id;
      addTransaction(newTx);
      showToast('Deposit declaration submitted for review. Your balance has not changed.', 'success');
      setTxHashOrRef('');
      setSenderAccountName('');
      setProofFile(null);
      setProofFileName('');
      setProofNotes('');
      setActiveTab('history');
    } catch (error: any) {
      showToast(error.message || 'Deposit request could not be saved. Your balance has not changed.', 'error');
    } finally {
      setIsProcessingDeposit(false);
    }
  };

  // Withdraw Submission
  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = parseFloat(withdrawAmount);
    if (!amountNum || amountNum <= 0) {
      showToast('Please enter a valid withdrawal amount', 'error');
      return;
    }

    if (amountNum > liveBalance) {
      showToast('Insufficient funds for this withdrawal amount', 'error');
      return;
    }

    if (withdrawMethod === 'crypto' && !withdrawAddress.trim()) {
      showToast('Please enter your recipient wallet address', 'error');
      return;
    }

    if (withdrawMethod === 'bank' && (!withdrawAccountNumber.trim() || !withdrawBankName.trim())) {
      showToast('Please complete all required bank settlement fields', 'error');
      return;
    }

    if ((withdrawMethod === 'skrill' || withdrawMethod === 'neteller') && !withdrawEWalletEmail.trim()) {
      showToast(`Please enter your ${withdrawMethod === 'skrill' ? 'Skrill' : 'Neteller'} account email`, 'error');
      return;
    }

    /*
     * Withdrawals are handled by POST /api/withdraw (server/controlPlane.ts).
     *
     * This used to be a stub: it validated the form, then toasted "withdrawal
     * requests are not currently available" and returned — while the endpoint was
     * fully built (KYC gate, per-account allow_withdrawals, balance lock, hold
     * debit, ledger entries, admin review queue, emails). Same shape as the
     * trading ticket that was never connected.
     *
     * The server is authoritative: it re-checks every gate, locks the balance row
     * and debits the hold itself. The client only sends intent and renders what
     * comes back, so a tampered client cannot withdraw past its balance.
     */
    setIsProcessingWithdraw(true);
    void (async () => {
      try {
        const destination: Record<string, string> = {
          address: withdrawAddress.trim(),
          memo: withdrawMemo.trim(),
          bankName: withdrawBankName.trim(),
          accountName: withdrawAccountName.trim(),
          accountNumber: withdrawAccountNumber.trim(),
          swift: withdrawSwift.trim(),
          walletEmail: withdrawEWalletEmail.trim(),
        };
        const response = await fetch('/api/withdraw', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: amountNum,
            currency: 'USD',
            method: withdrawMethod === 'crypto' ? `Crypto (${withdrawCryptoAsset.replace(/_/g, ' ')})` : withdrawMethod,
            ...destination,
          }),
        });
        const data = await readApiJson(response).catch(() => ({} as any));
        if (response.status === 401) {
          showToast('Sign in to submit a withdrawal request.', 'error');
          return;
        }
        if (!response.ok || data?.success !== true) {
          const code = String(data?.code || '');
          const friendly: Record<string, string> = {
            KYC_REQUIRED: 'Complete identity verification before withdrawing.',
            WITHDRAWALS_DISABLED: 'Withdrawals are disabled for this account. Contact support.',
            ACCOUNT_RESTRICTED: 'This account is restricted and cannot withdraw right now.',
            RISK_RESTRICTED: 'Withdrawals are paused pending an account review.',
            INSUFFICIENT_BALANCE: 'That amount exceeds your available balance.',
          };
          showToast(friendly[code] || data?.error || 'Your withdrawal request could not be created. No funds were deducted.', 'error');
          return;
        }
        // The server returns the post-hold balance; adopt it rather than guessing.
        const nextBalance = Number(data?.balance);
        if (Number.isFinite(nextBalance)) {
          setLiveBalance(nextBalance);
          setBalance(nextBalance);
        }
        const reference = String(data?.withdrawal?.id || '');
        setWithdrawAmount('');
        setWithdrawAddress('');
        setWithdrawMemo('');
        showToast(
          `Withdrawal request received. ${amountNum.toFixed(2)} USD is on hold pending review${reference ? ` · ref ${reference}` : ''}.`,
          'success',
        );
      } catch (error: any) {
        showToast(error?.message || 'Your withdrawal request could not be created. Check your connection — no funds were deducted.', 'error');
      } finally {
        setIsProcessingWithdraw(false);
      }
    })();
  };

  // Add User-Defined Saved Method
  const handleSaveUserMethod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMethodName.trim() || !newMethodIdentifier.trim()) {
      showToast('Please provide a method name and account number/address', 'error');
      return;
    }

    const createdMethod: UserSavedMethod = {
      id: `USR-MTH-${Date.now()}`,
      type: newMethodType,
      name: newMethodName.trim(),
      detail: newMethodIdentifier.trim(),
      subDetail: newMethodNetworkOrBank.trim() || undefined,
      brandIcon: newMethodType === 'card' ? 'visa' : newMethodType === 'crypto' ? 'usdt_trc20' : newMethodType === 'ewallet' ? 'skrill' : 'bank',
      addedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };

    const updated = [...userSavedMethods, createdMethod];
    setUserSavedMethods(updated);
    safeStorage.setItem('axi_user_saved_payment_methods', JSON.stringify(updated));
    showToast(`Payment method "${createdMethod.name}" added to your saved methods.`, 'success');
    
    // Reset Form
    setNewMethodName('');
    setNewMethodIdentifier('');
    setNewMethodNetworkOrBank('');
    setIsAddMethodModalOpen(false);
  };

  // Delete User Saved Method
  const handleDeleteUserMethod = (id: string) => {
    const updated = userSavedMethods.filter(m => m.id !== id);
    setUserSavedMethods(updated);
    safeStorage.setItem('axi_user_saved_payment_methods', JSON.stringify(updated));
    showToast('Payment method removed.', 'info');
  };

  const filteredTransactions = transactions.filter(t => {
    const isDeposit = t.type === 'Deposit' || t.amount > 0;
    if (historyFilter === 'deposit' && !isDeposit) return false;
    if (historyFilter === 'withdraw' && isDeposit) return false;

    if (historySearch.trim()) {
      const q = historySearch.toLowerCase();
      return (
        t.id?.toLowerCase().includes(q) ||
        t.method?.toLowerCase().includes(q) ||
        t.status?.toLowerCase().includes(q) ||
        t.amount?.toString().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="funds-workspace min-h-screen pb-24 bg-white">
      {/*
        Axi client-portal header: a plain white canvas, a 2rem/500 title, small
        grey support text, and a horizontal rule. The previous cream band with
        the breadcrumb, the yellow badge and the currency pills read like an
        admin console rather than a broker's funding page.
      */}
      <div className="border-b border-[#EEF0F1] bg-white">
        <div className="home-shell pt-8 pb-0">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div>
              <h1 className="text-[1.75rem] font-medium leading-tight tracking-[-0.02em] text-[#131315]">
                Add funds
              </h1>
              <p className="mt-1.5 text-[0.85rem] leading-6 text-[#54595E]">
                Choose a payment method, transfer the amount, and we will credit your account once
                the payment is confirmed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3 rounded-[4px] border border-[#DCDCE0] bg-white px-4 py-2.5">
                <span className="text-[0.65rem] font-medium uppercase tracking-[0.12em] text-[#8A8A8E]">
                  Available balance
                </span>
                <span className="text-[1.05rem] font-medium text-[#131315]">
                  {formatCurrency(liveBalance)}
                </span>
              </div>
              <CurrencySelector displayCurrency={displayCurrency} setDisplayCurrency={setDisplayCurrency} />
            </div>
          </div>

          {/* Axi-style tab strip: plain text with a 2px red underline on the active tab. */}
          <div className="mt-7 flex items-center gap-6 overflow-x-auto border-b border-transparent">
            {([
              { key: 'add_funds', label: 'Deposit' },
              { key: 'withdraw', label: 'Withdraw' },
              { key: 'history', label: `Funding History (${transactions.length})` },
              { key: 'my_methods', label: `Manage (${userSavedMethods.length})` },
            ] as const).map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className={`relative shrink-0 pb-3 text-[0.82rem] font-medium transition cursor-pointer ${
                  activeTab === tab.key
                    ? 'text-[#131315]'
                    : 'text-[#8A8A8E] hover:text-[#131315]'
                }`}
              >
                {tab.label}
                {activeTab === tab.key && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E4002E]" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Tab Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* ================= TAB 1: ADD FUNDS ================= */}
        {activeTab === 'add_funds' && (
          <>
          {/*
            Axi's own layout language: hairline rule, small red marker, quiet body
            copy. The previous amber alert read like a system warning rather than
            part of the product.
          */}
          <div className="mb-8 flex items-start gap-4 border border-[#EEF0F1] bg-white px-5 py-4 rounded-[4px]">
            <span className="mt-1.5 inline-block h-2 w-2 shrink-0 rotate-45 bg-[#E4002E]" aria-hidden="true" />
            <div>
              <p className="text-[0.9rem] font-medium text-[#131315]">{selectedMethodId === 'stripe_card' ? 'Card payments are received separately through Stripe' : 'Every deposit is verified before it is credited'}</p>
              <p className="mt-1 text-[0.8rem] leading-6 text-[#54595E]">{selectedMethodId === 'stripe_card' ? 'Your card payment goes to AxiTrades’ Stripe balance. It does not automatically fund or credit an MT4/MT5 or AxiTrades trading balance. Any account adjustment is handled separately by an administrator after payment confirmation.' : 'Declaring a transfer does not change your balance. A person checks the payment against the account received and credits it, and only then does your available balance move.'}</p>
            </div>
          </div>
          <div className="mb-6">
            <h2 className="mb-3 text-[1.15rem] font-medium tracking-[-0.01em] text-[#131315]">Deposit to</h2>
            <div className="flex items-center justify-between gap-4 rounded-[4px] border border-[#131315] bg-white px-5 py-4 shadow-[inset_0_0_0_1px_#131315]">
              <div className="flex items-center gap-3">
                <span className="rounded-[4px] bg-gradient-to-r from-[#E4002E] to-[#FF7A00] px-2.5 py-1.5 text-[0.68rem] font-black tracking-wide text-white">{depositPlatform.toUpperCase()}</span>
                <span>
                  <span className="block text-[0.95rem] font-medium text-[#131315]">{depositPlatform} {depositType}</span>
                  <span className="block text-[0.75rem] text-[#8A8A8E]">AxiTrades trading account</span>
                </span>
              </div>
              <span className="flex items-center gap-1.5 text-[0.95rem] font-medium text-[#131315]">USD {liveBalance.toFixed(2)}<ChevronRight className="w-4 h-4 text-[#8A8A8E]" aria-hidden="true" /></span>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Method Selection */}
            <div className="lg:col-span-7 space-y-6">
              {/* Amount */}
              <div>
                <div className="mb-3 flex items-baseline justify-between gap-4">
                  <h2 className="text-[1.15rem] font-medium tracking-[-0.01em] text-[#131315]">
                    {selectedMethodId === 'stripe_card' ? 'How much would you like to pay?' : 'How much would you like to deposit?'}
                  </h2>
                  <span className="shrink-0 text-[0.75rem] text-[#8A8A8E]">
                    Currency: <strong className="font-medium text-[#131315]">{displayCurrency}</strong>
                  </span>
                </div>

                {selectedMethodId === 'stripe_card' && stripePaymentType !== 'one_time' ? (
                  <div className="mb-3 rounded-[4px] border border-[#DCDCE0] bg-white px-4 py-4 text-sm text-[#3D3D42]">
                    {stripePaymentType === 'month' ? 'Monthly subscription' : 'Annual subscription'}
                    <strong className="ml-2 text-[#131315]">{stripePaymentType === 'month' ? (stripePricing.monthlyUsd ? `$${stripePricing.monthlyUsd.toFixed(2)} / month` : 'Price not configured') : (stripePricing.annualUsd ? `$${stripePricing.annualUsd.toFixed(2)} / year` : 'Price not configured')}</strong>
                  </div>
                ) : (
                  <>
                <div className="relative mb-3 max-w-[22rem]">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[1.15rem] font-medium text-[#8A8A8E]">
                    {displayCurrency === 'EUR' ? '€' : displayCurrency === 'GBP' ? '£' : '$'}
                  </span>
                  <input
                    type="number"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder="500.00"
                    min="1"
                    max={activeMethod?.maxDeposit ? String(convertFromUSD(Number(activeMethod.maxDeposit), displayCurrency).toFixed(2)) : undefined}
                    className="w-full rounded-[4px] border border-[#DCDCE0] bg-white py-3.5 pl-9 pr-4 text-[1.35rem] font-medium text-[#131315] outline-none transition focus:border-[#131315]"
                  />
                </div>


                <div className="flex flex-wrap gap-2">
                  {quickAmounts.map((amt) => {
                    const sym = displayCurrency === 'EUR' ? '€' : displayCurrency === 'GBP' ? '£' : '$';
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setDepositAmount(amt)}
                        className={`rounded-[3px] border px-3.5 py-2 text-[0.78rem] font-medium transition cursor-pointer ${
                          depositAmount === amt
                            ? 'border-[#131315] bg-[#131315] text-white'
                            : 'border-[#DCDCE0] bg-white text-[#3D3D42] hover:border-[#131315]'
                        }`}
                      >
                        {sym}{parseInt(amt).toLocaleString()}
                      </button>
                    );
                  })}
                </div>
                  </>
                )}
              </div>

              {/* Payment method tiles */}
              <div>
                <h2 className="mb-3 text-[1.15rem] font-medium tracking-[-0.01em] text-[#131315]">
                  Select payment method
                </h2>

                {depositMethods.length === 0 ? (
                  <div className="rounded-[4px] border border-[#E4E4E6] bg-[#F9F9F9] px-5 py-6">
                    <p className="text-[0.9rem] font-medium text-[#131315]">No payment method is open yet.</p>
                    <p className="mt-1.5 text-[0.8rem] leading-6 text-[#54595E]">
                      Our team has not switched on a funding route for this account. Nothing is
                      listed rather than showing a method that would not work. Contact support and
                      we will arrange a transfer for you.
                    </p>
                  </div>
                ) : (
                  <>
                    {([
                    ['Recommended', depositMethods.filter((m: any) => m.category === 'card' || m.type === 'card' || /card/i.test(`${m.id} ${m.name}`))],
                    ['Others', depositMethods.filter((m: any) => !(m.category === 'card' || m.type === 'card' || /card/i.test(`${m.id} ${m.name}`)))],
                  ] as const).filter(([, list]) => list.length > 0).map(([groupTitle, list]) => (
                    <div key={groupTitle} className="mt-6 first:mt-0">
                      <h3 className="mb-3 text-[0.82rem] font-semibold text-[#131315]">{groupTitle}</h3>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {list.map((method: any) => {
                          const isSelected = selectedMethodId === method.id;
                          const badge = processingBadge(method.processingTime);
                          return (
                            <button
                              type="button"
                              key={method.id}
                              onClick={() => setSelectedMethodId(method.id)}
                              aria-pressed={isSelected}
                              className={`flex flex-col rounded-[4px] border p-4 text-left transition cursor-pointer ${
                                isSelected
                                  ? 'border-[#E4002E] bg-[#FFF7F8] shadow-[inset_0_0_0_1px_#E4002E]'
                                  : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <PaymentMethodBrandIcon id={method.iconId} className="h-8 w-11 shrink-0" />
                                <span className={`grid h-[1.05rem] w-[1.05rem] shrink-0 place-items-center rounded-full border ${
                                  isSelected ? 'border-[#E4002E]' : 'border-[#C4C8CC]'
                                }`} aria-hidden="true">
                                  {isSelected && <span className="h-[0.55rem] w-[0.55rem] rounded-full bg-[#E4002E]" />}
                                </span>
                              </div>

                              <span className="mt-3 text-[0.9rem] font-medium leading-snug text-[#131315]">
                                {method.name}
                              </span>
                              {method.description && (
                                <span className="mt-1 line-clamp-2 text-[0.75rem] leading-5 text-[#8A8A8E]">
                                  {method.description}
                                </span>
                              )}

                              <span className="mt-3 flex items-center gap-1.5 text-[0.7rem] text-[#54595E]">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {badge.label}
                                <span className="text-[#C4C8CC]">·</span>
                                {Number(method.feePercent || 0) > 0
                                  ? <span className="text-[#0F6B3A]">{method.fee}</span>
                                  : <span>0% fee</span>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  </>
                )}
              </div>
            </div>

            {/* Right: summary + instructions */}
            <div className="lg:col-span-5">
              <div className="sticky top-6 space-y-5">
                <div className="rounded-[4px] border border-[#DCDCE0] bg-white p-6">
                  <div className="flex items-center justify-between gap-4 border-b border-[#EEF0F1] pb-4">
                    <h3 className="text-[1.05rem] font-medium text-[#131315]">{selectedMethodId === 'stripe_card' ? 'Card payment' : 'Your deposit'}</h3>
                    <span className="rounded-[2px] border border-[#E4E4E6] bg-[#F9F9F9] px-2 py-0.5 text-[0.62rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">
                      Awaiting payment
                    </span>
                  </div>

                {/*
                  No fee and no "total credited" line, because the platform does
                  not charge a deposit fee and cannot promise a credited figure
                  before review. Showing an invented total here was the kind of
                  claim this build is meant to remove.
                */}
                  <dl className="mt-4 space-y-2.5 text-[0.82rem]">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#54595E]">Amount</dt>
                      <dd className="font-medium text-[#131315]">{formatCurrency(numericDepositUSD)}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#54595E]">Method</dt>
                      <dd className="font-medium text-[#131315]">{activeMethod?.name || 'Not selected'}</dd>
                    </div>
                    {activeMethod && processingBadge(activeMethod.processingTime).label !== 'Configured' && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-[#54595E]">Time to account</dt>
                        <dd className="font-medium text-[#131315]">{processingBadge(activeMethod.processingTime).label}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-4">
                      <dt className="text-[#54595E]">Fees</dt>
                      <dd className="font-medium text-[#131315]">Free</dd>
                    </div>
                  </dl>
                  {selectedMethodId !== 'stripe_card' && (
                    <p className="mt-4 border-t border-[#EEF0F1] pt-3 text-[0.75rem] leading-5 text-[#8A8A8E]">
                      Your balance stays unchanged until a person confirms the payment arrived.
                    </p>
                  )}
                </div>

                {selectedMethodId === 'stripe_card' && (
                  <form className="space-y-4" onSubmit={async (event) => {
                    event.preventDefault();
                    setStripePaymentError('');
                    if (!stripePricing.enabled) { setStripePaymentError('Card payments are temporarily unavailable. Please choose another payment method or contact support.'); return; }
                    const email = stripeCustomerEmail.trim().toLowerCase();
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setStripePaymentError('Enter a valid email address.'); return; }
                    const isSubscription = stripePaymentType !== 'one_time';
                    const amount = Number(numericDepositUSD);
                    if (!isSubscription && (!Number.isFinite(amount) || amount < stripePricing.minAmountUsd || amount > stripePricing.maxAmountUsd || Math.round(amount * 100) !== amount * 100)) {
                      setStripePaymentError(`Enter an amount between $${stripePricing.minAmountUsd.toFixed(2)} and $${stripePricing.maxAmountUsd.toFixed(2)} USD.`); return;
                    }
                    if (isSubscription && !(stripePaymentType === 'month' ? stripePricing.monthlyUsd : stripePricing.annualUsd)) { setStripePaymentError('The selected subscription price is not configured yet.'); return; }
                    setIsProcessingDeposit(true);
                    try {
                      const response = await authenticatedFetch(isSubscription ? '/api/service-payments/subscription' : '/api/service-payments/checkout', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(isSubscription ? { email, interval: stripePaymentType } : { email, amount }),
                      });
                      const data = await readApiJson(response);
                      if (!response.ok || !data.url) throw new Error(data.error || 'Card checkout is temporarily unavailable.');
                      window.location.assign(data.url);
                    } catch (error: any) {
                      setStripePaymentError(error?.message || 'Card payment could not be started.');
                      setIsProcessingDeposit(false);
                    }
                  }}>
                    <div className="space-y-2">
                      <label htmlFor="stripe-payment-type" className="block text-[0.75rem] font-medium text-[#54595E]">Payment type</label>
                      <select id="stripe-payment-type" value={stripePaymentType} onChange={(event) => setStripePaymentType(event.target.value as 'one_time' | 'month' | 'year')} className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-3 text-[0.85rem] text-[#131315] outline-none focus:border-[#131315]">
                        <option value="one_time">One-time payment</option>
                        <option value="month" disabled={!stripePricing.monthlyUsd}>Monthly subscription{stripePricing.monthlyUsd ? ` — $${stripePricing.monthlyUsd.toFixed(2)} / month` : ' — unavailable'}</option>
                        <option value="year" disabled={!stripePricing.annualUsd}>Annual subscription{stripePricing.annualUsd ? ` — $${stripePricing.annualUsd.toFixed(2)} / year` : ' — unavailable'}</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="stripe-payment-email" className="block text-[0.75rem] font-medium text-[#54595E]">Email address</label>
                      <input id="stripe-payment-email" type="email" autoComplete="email" required maxLength={254} value={stripeCustomerEmail} onChange={(event) => setStripeCustomerEmail(event.target.value)} placeholder="you@example.com" className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-3 text-[0.85rem] text-[#131315] outline-none focus:border-[#131315]" />
                    </div>
                    {stripePaymentError && <p role="alert" className="text-[0.78rem] text-red-600">{stripePaymentError}</p>}
                    <button type="submit" disabled={isProcessingDeposit || !stripePricing.enabled} className="w-full rounded-[4px] bg-[#131315] px-5 py-3.5 text-sm font-bold text-white transition hover:bg-[#2A2A2E] disabled:cursor-not-allowed disabled:opacity-60">
                      {isProcessingDeposit ? 'Opening Stripe Checkout…' : !stripePricing.loaded ? 'Checking card payment availability…' : !stripePricing.enabled ? 'Card payments temporarily unavailable' : 'Continue with Stripe Card Payment'}
                    </button>
                    {stripePricing.loaded && !stripePricing.enabled && (
                      <p role="alert" className="text-[0.78rem] text-red-600">Card payments are not open yet. Please choose another payment method or contact support.</p>
                    )}
                    <p className="text-[0.72rem] leading-5 text-[#70757A]">Stripe receives this payment directly. AxiTrades does not automatically add it to a trading account; any separate account credit is handled manually after the payment is confirmed.</p>
                  </form>
                )}


                {/* Method 2: Skrill / Neteller / Perfect Money */}
                {([ 'skrill', 'neteller', 'perfectmoney', 'paypal' ].includes(selectedMethodId) || Boolean(activeMethod && activeMethod.category === 'wallet')) && (() => {
                  const customMethodConfig = paymentConfig.paymentMethods?.find(m => m.id === selectedMethodId);
                  // Only ever show a destination the platform configured server-side.
                  // If none is configured the merchant block is hidden below, never a fabricated account.
                  const merchantAccount = customMethodConfig?.walletIdentifier || customMethodConfig?.walletAddress || customMethodConfig?.account || '';
                  const methodInstructions = customMethodConfig?.instructions || (
                    merchantAccount
                      ? `Transfer funds to the official Axi ${activeMethod?.name || selectedMethodId} account below, then enter your transaction reference ID to confirm:`
                      : `The Axi ${activeMethod?.name || selectedMethodId} receiving account is being configured by the platform. Please contact support to complete your deposit.`
                  );

                  return (
                    <div className="space-y-4">
                      <div className="bg-white border border-[#EEF0F1] rounded-[4px] p-4 text-[0.8rem] text-[#54595E] space-y-2">
                        <div className="flex items-center gap-2 text-[0.85rem] font-medium text-[#131315]">
                          <PaymentMethodBrandIcon id={selectedMethodId} className="w-6 h-4" />
                          {activeMethod?.name || selectedMethodId} transfer details
                        </div>
                        <p className="leading-6">{methodInstructions}</p>
                        {merchantAccount ? (
                        <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 uppercase font-bold">
                            <span>Axi Merchant Account</span>
                            <span className="text-brand-red font-semibold">Click to copy</span>
                          </div>
                          <div 
                            onClick={() => handleCopy(merchantAccount, selectedMethodId)}
                            className="font-mono text-sm font-black text-slate-900 select-all p-2 rounded hover:bg-slate-100 transition cursor-pointer flex items-center justify-between border border-transparent hover:border-slate-200"
                            title="Click to copy account ID"
                          >
                            <span>{merchantAccount}</span>
                            <span className="text-xs text-slate-400">
                              {copiedKey === selectedMethodId ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                            </span>
                          </div>
                        </div>
                        ) : detailRequest?.status === 'issued' && detailRequest.details ? (
                          /* ---- administrator has issued a live reference ---- */
                          <div className="bg-white p-3 rounded-[4px] border border-[#EEF0F1] space-y-2">
                            <div className="flex items-center justify-between text-[0.65rem] uppercase tracking-[0.1em] text-[#8A8A8E]">
                              <span>Transfer to</span>
                              <span className="text-[#E4002E]">Click to copy</span>
                            </div>
                            {[
                              ['Account name', detailRequest.details.accountName],
                              ['Account / handle', detailRequest.details.accountOrHandle],
                              ['Bank', detailRequest.details.bankName],
                              ['Reference', detailRequest.details.reference],
                            ].filter(([, v]) => Boolean(v)).map(([label, value]) => (
                              <div
                                key={String(label)}
                                onClick={() => handleCopy(String(value), String(label))}
                                className="flex items-center justify-between gap-3 border border-transparent hover:border-[#EEF0F1] rounded-[3px] px-2 py-1.5 cursor-pointer"
                                title={`Copy ${label}`}
                              >
                                <span className="text-[0.7rem] text-[#8A8A8E]">{label}</span>
                                <span className="font-mono text-[0.78rem] font-medium text-[#131315] break-all text-right">
                                  {String(value)}
                                </span>
                              </div>
                            ))}
                            {detailRequest.details.note && (
                              <p className="text-[0.72rem] leading-5 text-[#54595E]">{detailRequest.details.note}</p>
                            )}
                            {detailRequest.expiresAt && (
                              <p className="text-[0.7rem] text-[#7A6A3A] bg-[#FDF9EE] border border-[#F0E4C8] rounded-[3px] px-2 py-1.5">
                                These details expire {new Date(detailRequest.expiresAt).toLocaleString()}. Request
                                again if that passes before you send.
                              </p>
                            )}
                          </div>
                        ) : detailRequest?.status === 'requested' ? (
                          /* ---- waiting on an operator ---- */
                          <div className="bg-[#F9F9F9] border border-[#EEF0F1] rounded-[4px] p-3 text-[0.75rem] leading-5 text-[#54595E]">
                            <span className="font-medium text-[#131315]">Details requested.</span> Our support team
                            will provide the account to transfer to. This page updates automatically, so you can leave it
                            open and come back.
                          </div>
                        ) : detailRequest?.status === 'declined' ? (
                          <div className="bg-[#FDF2F2] border border-[#F0D6D6] rounded-[4px] p-3 text-[0.75rem] leading-5 text-[#8A1C1C]">
                            This route is not available for your account
                            {detailRequest.declineReason ? `: ${detailRequest.declineReason}` : '.'}
                          </div>
                        ) : (
                          /* ---- nothing requested yet ---- */
                          <div className="space-y-2">
                            <p className="text-[0.75rem] leading-5 text-[#54595E]">
                              This method has no standing account. Contact support to request the
                              details for your transfer.
                            </p>
                            <button
                              type="button"
                              onClick={() => void requestDepositDetails()}
                              disabled={detailBusy}
                              className="w-full rounded-[4px] border border-[#131315] px-4 py-2.5 text-[0.8rem] font-medium text-[#131315] hover:bg-[#131315] hover:text-white transition disabled:opacity-50"
                            >
                              {detailBusy ? 'Sending request…' : 'Request payment details'}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Proof Form */}
                      <form onSubmit={handleTransferCompletionSubmit} className="space-y-3">
                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                            Your {activeMethod?.name || selectedMethodId} Transaction ID / Ref *
                          </label>
                          <input
                            type="text"
                            required
                            value={txHashOrRef}
                            onChange={(e) => setTxHashOrRef(e.target.value)}
                            placeholder={`e.g. ${selectedMethodId === 'skrill' ? 'SKR-99201948' : selectedMethodId === 'neteller' ? 'NET-88291048' : 'PM-Batch-849201'}`}
                            className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono text-slate-900 outline-none focus:border-brand-red"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                            Sender Account Email / Name
                          </label>
                          <input
                            type="text"
                            value={senderAccountName}
                            onChange={(e) => setSenderAccountName(e.target.value)}
                            placeholder="Your registered email on the payment platform"
                            className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 outline-none focus:border-brand-red"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                            Upload Payment Receipt / Screenshot (Optional)
                          </label>
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer py-2 px-3 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1.5 transition">
                              <Upload className="w-3.5 h-3.5" />
                              {proofFileName ? 'Change Receipt' : 'Attach Screenshot'}
                              <input type="file" accept="image/*,.pdf" onChange={handleFileUpload} className="hidden" />
                            </label>
                            {proofFileName && (
                              <span className="text-xs font-mono text-emerald-600 truncate max-w-[180px]">{proofFileName}</span>
                            )}
                          </div>
                        </div>

                        <button
                          type="submit"
                          className="w-full bg-slate-900 hover:bg-slate-800 active:bg-black text-white font-black py-3.5 px-4 rounded-xl text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          Confirm {activeMethod?.name || selectedMethodId} Transfer
                        </button>
                      </form>
                    </div>
                  );
                })()}

                {/* Method 3: Bank Wire & Instant Bank */}
                {([ 'bank_wire', 'bank_instant', 'bankTransfer', 'bank-transfer' ].includes(selectedMethodId) || Boolean(activeMethod && ['bank','local','cash'].includes(String(activeMethod.category || '')))) && (
                  <div className="space-y-4">
                    {(() => {
                      // A catalogue bank/local/cash method (PIX, local bank transfer,
                      // mobile money, ...) carries its own receiving details; the
                      // legacy bankSettings block only describes the international
                      // bank transfer. Prefer the selected method's own destination
                      // and fall back to the international account for ''
                      const m: any = activeMethod || {};
                      const dest = {
                        bankName: m.bankName || m.name || '',
                        accountName: m.accountName || '',
                        accountNumber: m.accountNumber || m.account || m.walletAddress || m.accountIdentifier || '',
                        swiftBic: m.swiftBic || '',
                        routingNumber: m.routingNumber || '',
                        bankAddress: m.bankAddress || '',
                      };
                      const legacyMatch = ['bank_wire', 'bank_instant', 'bankTransfer', 'bank-transfer'].includes(selectedMethodId);
                      const effective = (!legacyMatch && (dest.accountNumber || dest.bankName)) ? dest : bankSettings;
                      const ready = Boolean(effective.accountNumber && effective.bankName);
                      const rows: [string, string][] = [
                        ['Beneficiary bank', effective.bankName],
                        ['Account name', effective.accountName],
                        ['Account number / IBAN', effective.accountNumber],
                        ['SWIFT / BIC', effective.swiftBic || ''],
                        ['Routing / sort code', effective.routingNumber || ''],
                        ['Bank address', effective.bankAddress || ''],
                      ];
                      return (!ready) ? (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-5 text-xs space-y-3">
                        <div className="font-extrabold text-amber-900 flex items-center gap-2 text-sm">
                          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                          Bank Wire Settlement Account Not Configured
                        </div>
                        <p className="text-slate-700 leading-relaxed">
                          Bank wire settlement details are not currently available.
                        </p>
                        <p className="text-slate-700 leading-relaxed">
                          Please contact support for an alternative funding method.
                        </p>
                        <p className="text-slate-600 text-[11px]">
                          Your account balance is updated only after a configured payment method has been independently verified and approved.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-[4px] border border-[#DCDCE0] bg-white p-4">
                          <div className="mb-3 flex items-center justify-between gap-3">
                            <span className="flex items-center gap-2 text-[0.85rem] font-medium text-[#131315]">
                              <Building2 className="h-4 w-4 text-[#54595E]" aria-hidden="true" />
                              Transfer to this bank account
                            </span>
                            <span className="text-[0.62rem] font-medium uppercase tracking-[0.1em] text-[#E4002E]">
                              Click to copy
                            </span>
                          </div>

                          <dl className="space-y-2 text-[0.78rem]">
                            {rows.filter(([, v]) => Boolean(v)).map(([label, value]) => (
                              <div
                                key={label}
                                onClick={() => handleCopy(String(value), label)}
                                title={`Copy ${label}`}
                                className="flex cursor-pointer items-baseline justify-between gap-4 rounded-[3px] border border-transparent px-2 py-1.5 transition hover:border-[#EEF0F1] hover:bg-[#F9F9F9]"
                              >
                                <dt className="shrink-0 text-[#8A8A8E]">{label}</dt>
                                <dd className="min-w-0 break-all text-right font-mono text-[0.78rem] font-medium text-[#131315]">
                                  {copiedKey === label ? <Check className="ml-auto h-3.5 w-3.5 text-[#0F6B3A]" /> : value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>

                        {/* Proof Form */}
                        <form onSubmit={handleTransferCompletionSubmit} className="space-y-3">
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                              Bank Wire Reference Number / Transaction ID *
                            </label>
                            <input
                              type="text"
                              required
                              value={txHashOrRef}
                              onChange={(e) => setTxHashOrRef(e.target.value)}
                              placeholder="e.g. WIRE-8849102 or Bank Transfer Ref"
                              className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono text-slate-900 outline-none focus:border-brand-red"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                              Sender Full Name / Remitting Bank
                            </label>
                            <input
                              type="text"
                              value={senderAccountName}
                              onChange={(e) => setSenderAccountName(e.target.value)}
                              placeholder="Name of account holder sending the transfer"
                              className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900 outline-none focus:border-brand-red"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                              Upload Bank Wire Receipt / Slip (Optional)
                            </label>
                            <div className="flex items-center gap-2">
                              <label className="cursor-pointer py-2 px-3 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 flex items-center gap-1.5 transition">
                                <Upload className="w-3.5 h-3.5" />
                                {proofFileName ? 'Change File' : 'Upload Wire Slip'}
                                <input type="file" accept="image/*,.pdf" onChange={handleFileUpload} className="hidden" />
                              </label>
                              {proofFileName && (
                                <span className="text-xs font-mono text-emerald-600 truncate max-w-[180px]">{proofFileName}</span>
                              )}
                            </div>
                          </div>

                          <button
                            type="submit"
                            className="w-full bg-slate-900 hover:bg-slate-800 active:bg-black text-white font-black py-3.5 px-4 rounded-xl text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            Submit Bank Transfer Confirmation
                          </button>
                        </form>
                      </>
                    );
                    })()}
                  </div>
                )}

                {/* Method 4: Cryptocurrency Deposit */}
                {(activeMethod?.category === 'crypto' || activeMethod?.type === 'crypto') && (
                  <div className="space-y-5">
                    <div className="rounded-[4px] border border-[#DCDCE0] bg-white p-5">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-[0.85rem] font-medium text-[#131315]">
                          <PaymentMethodBrandIcon
                            id={activeCryptoCoin.known ? activeCryptoCoin.icon : CRYPTO_FALLBACK_ICON}
                            className="h-6 w-6 shrink-0"
                          />
                          Send {cryptoTransferTitle(activeCryptoCoin, activeCryptoNetwork)} to this address
                        </span>
                        <span className="text-[0.62rem] font-medium uppercase tracking-[0.1em] text-[#E4002E]">
                          Click to copy
                        </span>
                      </div>

                      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                        {activeCryptoWallet?.address ? (
                          <div className="shrink-0 rounded-[4px] border border-[#E4E4E6] bg-white p-2.5">
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(activeCryptoWallet.address)}`}
                              alt={`QR code for the ${activeCryptoWallet?.network || 'crypto'} deposit address`}
                              className="h-32 w-32"
                            />
                          </div>
                        ) : null}

                        <div className="min-w-0 flex-1 space-y-3">
                          <div>
                            <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">
                              Deposit address{activeCryptoCoin.known ? ` (${cryptoTransferTitle(activeCryptoCoin, activeCryptoNetwork)})` : activeCryptoWallet?.network ? ` (${activeCryptoWallet.network})` : ''}
                            </label>
                            <button
                              type="button"
                              onClick={() => handleCopy(activeCryptoWallet?.address || '', 'address')}
                              title="Click to copy the deposit address"
                              className="flex w-full items-center gap-2 rounded-[4px] border border-[#DCDCE0] bg-[#F9F9F9] px-3 py-2.5 text-left transition hover:border-[#131315]"
                            >
                              <span className="min-w-0 flex-1 break-all font-mono text-[0.78rem] text-[#131315]">
                                {activeCryptoWallet?.address || 'No address configured yet'}
                              </span>
                              {copiedKey === 'address'
                                ? <Check className="h-4 w-4 shrink-0 text-[#0F6B3A]" />
                                : <Copy className="h-4 w-4 shrink-0 text-[#8A8A8E]" />}
                            </button>
                          </div>

                          {activeCryptoWallet?.memo && (
                            <div>
                              <label className="mb-1 block text-[0.65rem] font-medium uppercase tracking-[0.1em] text-[#8A6D00]">
                                Destination memo / tag (required for {walletDisplayLabel})
                              </label>
                              <button
                                type="button"
                                onClick={() => handleCopy(activeCryptoWallet.memo || '', 'memo')}
                                title="Click to copy the destination memo"
                                className="flex w-full items-center gap-2 rounded-[4px] border border-[#F0E4C8] bg-[#FDF9EE] px-3 py-2.5 text-left transition hover:border-[#C9A227]"
                              >
                                <span className="min-w-0 flex-1 break-all font-mono text-[0.78rem] font-medium text-[#5C4700]">
                                  {activeCryptoWallet.memo}
                                </span>
                                {copiedKey === 'memo'
                                  ? <Check className="h-4 w-4 shrink-0 text-[#0F6B3A]" />
                                  : <Copy className="h-4 w-4 shrink-0 text-[#8A6D00]" />}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="mt-4 border-t border-[#EEF0F1] pt-3 text-[0.75rem] leading-5 text-[#8A8A8E]">
                        Send only {cryptoSendOnly(activeCryptoCoin, activeCryptoNetwork)} to this address. Transfers on any
                        other network cannot be recovered.
                      </p>
                    </div>

                    {/* Proof Form for Crypto */}
                    <form onSubmit={handleTransferCompletionSubmit} className="space-y-3">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                          {cryptoProofMeta.label}
                        </label>
                        <input
                          type="text"
                          required
                          value={txHashOrRef}
                          onChange={(e) => setTxHashOrRef(e.target.value)}
                          placeholder={cryptoProofMeta.hint}
                          className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono text-slate-900 outline-none focus:border-brand-red"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                          Sending Wallet Address (Optional)
                        </label>
                        <input
                          type="text"
                          value={senderAccountName}
                          onChange={(e) => setSenderAccountName(e.target.value)}
                          placeholder="Your personal wallet address from which crypto was sent"
                          className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono text-slate-900 outline-none focus:border-brand-red"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-slate-900 hover:bg-slate-800 active:bg-black text-white font-black py-3.5 px-4 rounded-xl text-xs uppercase tracking-wider transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        I Have Completed The Transfer
                      </button>
                    </form>
                  </div>
                )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 2: WITHDRAW ================= */}
        {activeTab === 'withdraw' && (
          <div className="mx-auto max-w-3xl">
            <div className="rounded-[4px] border border-[#DCDCE0] bg-white p-8">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#EEF0F1] pb-5">
                <div>
                  <h2 className="text-[1.5rem] font-medium tracking-[-0.01em] text-[#131315]">Withdraw funds</h2>
                  <p className="mt-1 text-[0.85rem] leading-6 text-[#54595E]">
                    Withdraw to the same destination you funded from, or to a nominated account.
                  </p>
                </div>
                <div className="text-right">
                  <span className="block text-[0.65rem] font-medium uppercase tracking-[0.12em] text-[#8A8A8E]">Available to withdraw</span>
                  <span className="text-[1.35rem] font-medium text-[#131315]">{formatCurrency(liveBalance)}</span>
                </div>
              </div>

              {/*
                * If the account cannot withdraw, say so before the customer fills
                * in a wallet address. The server enforces the same gates; this only
                * stops the form pretending to be available.
                */}
              {withdrawCapability.known && !withdrawCapability.allowed && (
                <div className="rounded-[4px] border border-[#F0E4C8] bg-[#FDF9EE] p-4">
                  <p className="text-[0.78rem] font-medium text-[#5C4700]">Withdrawals are not available on this account yet</p>
                  <p className="mt-1.5 text-[0.82rem] leading-6 text-[#5C4700]">{withdrawCapability.reason}</p>
                </div>
              )}
              {withdrawCapability.known && withdrawCapability.allowed && withdrawCapability.kycStatus && !['APPROVED', 'VERIFIED'].includes(String(withdrawCapability.kycStatus).toUpperCase()) && (
                <div className="rounded-[4px] border border-[#F0E4C8] bg-[#FDF9EE] p-4">
                  <p className="text-[0.78rem] font-medium text-[#5C4700]">Verification is not complete yet</p>
                  <p className="mt-1.5 text-[0.82rem] leading-6 text-[#5C4700]">
                    You can still request a withdrawal. It will be sent to our team for review, and verification may be requested before it is paid out.
                  </p>
                  <button
                    type="button"
                    onClick={() => setView('settings')}
                    className="mt-3 rounded-[4px] bg-[#131315] px-4 py-2 text-[0.78rem] font-medium text-white"
                  >
                    Complete verification
                  </button>
                </div>
              )}

              <form onSubmit={handleWithdrawSubmit} className="space-y-6">
                {/* Method selector */}
                <div>
                  <label className="mb-3 block text-[1.05rem] font-medium tracking-[-0.01em] text-[#131315]">
                    Select Withdrawal Channel
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('crypto')}
                      className={`rounded-[4px] border p-4 text-left transition cursor-pointer ${
                        withdrawMethod === 'crypto'
                          ? 'border-[#E4002E] bg-[#FFF7F8] shadow-[inset_0_0_0_1px_#E4002E]'
                          : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
                      }`}
                    >
                      <Wallet className="w-5 h-5 text-slate-800 mb-1.5" />
                      <div className="text-[0.85rem] font-medium text-[#131315]">Crypto</div>
                      <div className="text-[0.72rem] text-[#8A8A8E]">USDT, BTC</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('bank')}
                      className={`rounded-[4px] border p-4 text-left transition cursor-pointer ${
                        withdrawMethod === 'bank'
                          ? 'border-[#E4002E] bg-[#FFF7F8] shadow-[inset_0_0_0_1px_#E4002E]'
                          : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
                      }`}
                    >
                      <Building2 className="w-5 h-5 text-slate-800 mb-1.5" />
                      <div className="text-[0.85rem] font-medium text-[#131315]">Bank Wire</div>
                      <div className="text-[0.72rem] text-[#8A8A8E]">SWIFT / ACH</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('skrill')}
                      className={`rounded-[4px] border p-4 text-left transition cursor-pointer ${
                        withdrawMethod === 'skrill'
                          ? 'border-[#E4002E] bg-[#FFF7F8] shadow-[inset_0_0_0_1px_#E4002E]'
                          : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
                      }`}
                    >
                      <PaymentMethodBrandIcon id="skrill" className="w-6 h-4 mb-1.5" />
                      <div className="text-[0.85rem] font-medium text-[#131315]">Skrill</div>
                      <div className="text-[0.72rem] text-[#8A8A8E]">E-Wallet</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('neteller')}
                      className={`rounded-[4px] border p-4 text-left transition cursor-pointer ${
                        withdrawMethod === 'neteller'
                          ? 'border-[#E4002E] bg-[#FFF7F8] shadow-[inset_0_0_0_1px_#E4002E]'
                          : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
                      }`}
                    >
                      <PaymentMethodBrandIcon id="neteller" className="w-6 h-4 mb-1.5" />
                      <div className="text-[0.85rem] font-medium text-[#131315]">Neteller</div>
                      <div className="text-[0.72rem] text-[#8A8A8E]">E-Wallet</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWithdrawMethod('card')}
                      className={`rounded-[4px] border p-4 text-left transition cursor-pointer ${
                        withdrawMethod === 'card'
                          ? 'border-[#E4002E] bg-[#FFF7F8] shadow-[inset_0_0_0_1px_#E4002E]'
                          : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
                      }`}
                    >
                      <CreditCard className="w-5 h-5 text-slate-800 mb-1.5" />
                      <div className="text-[0.85rem] font-medium text-[#131315]">Card Refund</div>
                      <div className="text-[0.72rem] text-[#8A8A8E]">Original Card</div>
                    </button>
                  </div>
                </div>

                {/* Amount input */}
                <div>
                  <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">
                    Withdrawal Amount ($ USD)
                  </label>
                  <div className="relative mb-3">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">$</span>
                    <input
                      type="number"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="0.00"
                      max={liveBalance}
                      min="10"
                      className="w-full rounded-[4px] border border-[#DCDCE0] bg-white py-3 pl-9 pr-4 text-[1.35rem] font-medium text-[#131315] outline-none transition focus:border-[#131315]"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    {[25, 50, 75, 100].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setWithdrawAmount((liveBalance * (pct / 100)).toFixed(2))}
                        className="py-1.5 px-3 text-xs font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                      >
                        {pct === 100 ? 'Max (100%)' : `${pct}%`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dynamic Destination Fields */}
                {withdrawMethod === 'crypto' && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">
                        Select Cryptocurrency Asset
                      </label>
                      <select
                        value={withdrawCryptoAsset}
                        onChange={(e) => setWithdrawCryptoAsset(e.target.value)}
                        className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 text-[0.85rem] font-medium text-[#131315] outline-none transition focus:border-[#131315]"
                      >
                        <option value="usdt_trc20">Tether (USDT) - TRON TRC20 (Fastest)</option>
                        <option value="usdt_erc20">Tether (USDT) - Ethereum ERC20</option>
                        <option value="btc">Bitcoin (BTC) - Bitcoin Mainnet</option>
                        <option value="eth">Ethereum (ETH) - ERC20</option>
                        <option value="usdc">USD Coin (USDC) - ERC20</option>
                        <option value="sol">Solana (SOL) - Solana Mainnet</option>
                        <option value="xrp">Ripple (XRP) - Ripple Ledger</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">
                        Recipient Destination Wallet Address
                      </label>
                      <input
                        type="text"
                        value={withdrawAddress}
                        onChange={(e) => setWithdrawAddress(e.target.value)}
                        placeholder="Paste your external wallet address"
                        className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 font-mono text-[0.85rem] text-[#131315] outline-none transition focus:border-[#131315]"
                      />
                    </div>
                  </div>
                )}

                {withdrawMethod === 'bank' && (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">Bank Name</label>
                        <input
                          type="text"
                          value={withdrawBankName}
                          onChange={(e) => setWithdrawBankName(e.target.value)}
                          placeholder="e.g. JPMorgan Chase"
                          className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 text-[0.85rem] text-[#131315] outline-none transition focus:border-[#131315]"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">Beneficiary Account Name</label>
                        <input
                          type="text"
                          value={withdrawAccountName}
                          onChange={(e) => setWithdrawAccountName(e.target.value)}
                          placeholder="Full Name on Account"
                          className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 text-[0.85rem] text-[#131315] outline-none transition focus:border-[#131315]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">Account Number / IBAN</label>
                        <input
                          type="text"
                          value={withdrawAccountNumber}
                          onChange={(e) => setWithdrawAccountNumber(e.target.value)}
                          placeholder="Account or IBAN"
                          className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 text-[0.85rem] text-[#131315] outline-none transition focus:border-[#131315]"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">SWIFT / BIC Code</label>
                        <input
                          type="text"
                          value={withdrawSwift}
                          onChange={(e) => setWithdrawSwift(e.target.value)}
                          placeholder="e.g. CHASUS33XXX"
                          className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 text-[0.85rem] text-[#131315] outline-none transition focus:border-[#131315]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(withdrawMethod === 'skrill' || withdrawMethod === 'neteller') && (
                  <div className="space-y-4 pt-2">
                    <div>
                      <label className="mb-1.5 block text-[0.68rem] font-medium uppercase tracking-[0.1em] text-[#8A8A8E]">
                        Recipient {withdrawMethod === 'skrill' ? 'Skrill' : 'Neteller'} Account Email
                      </label>
                      <input
                        type="email"
                        required
                        value={withdrawEWalletEmail}
                        onChange={(e) => setWithdrawEWalletEmail(e.target.value)}
                        placeholder="your-email@example.com"
                        className="w-full rounded-[4px] border border-[#DCDCE0] bg-white px-3.5 py-2.5 text-[0.85rem] text-[#131315] outline-none transition focus:border-[#131315]"
                      />
                    </div>
                  </div>
                )}

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={isProcessingWithdraw || !withdrawAmount || parseFloat(withdrawAmount) <= 0 || (withdrawCapability.known && !withdrawCapability.allowed)}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] bg-[#E4002E] px-6 py-3.5 text-[0.85rem] font-medium text-white transition hover:bg-[#C8001F] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isProcessingWithdraw ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Submitting Withdrawal Request...
                    </>
                  ) : (
                    <>
                      <ArrowUpRight className="w-4 h-4" />
                      Submit Withdrawal Request (${parseFloat(withdrawAmount || '0').toLocaleString()})
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ================= TAB 3: TRANSACTION HISTORY ================= */}
        {activeTab === 'history' && (
          <div className="space-y-6">
            {/* Filter Bar */}
            <div className="rounded-[4px] border border-[#DCDCE0] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setHistoryFilter('all')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-[4px] transition cursor-pointer ${
                    historyFilter === 'all'
                      ? 'bg-[#131315] text-white'
                      : 'bg-white text-[#54595E] border border-[#DCDCE0] hover:border-[#131315]'
                  }`}
                >
                  All ({transactions.length})
                </button>
                <button
                  onClick={() => setHistoryFilter('deposit')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-[4px] transition cursor-pointer ${
                    historyFilter === 'deposit'
                      ? 'bg-[#131315] text-white'
                      : 'bg-white text-[#54595E] border border-[#DCDCE0] hover:border-[#131315]'
                  }`}
                >
                  Deposits
                </button>
                <button
                  onClick={() => setHistoryFilter('withdraw')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-[4px] transition cursor-pointer ${
                    historyFilter === 'withdraw'
                      ? 'bg-[#131315] text-white'
                      : 'bg-white text-[#54595E] border border-[#DCDCE0] hover:border-[#131315]'
                  }`}
                >
                  Withdrawals
                </button>
              </div>

              <div className="relative w-full sm:w-64">
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search reference or method..."
                  className="w-full pl-3 pr-4 py-2 bg-white border border-[#DCDCE0] rounded-[4px] text-xs text-slate-900 outline-none focus:border-brand-red transition"
                />
              </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-[4px] border border-[#EEF0F1] shadow-xs overflow-hidden">
              {filteredTransactions.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <Clock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-sm font-bold text-slate-900">No Transactions Found</h3>
                  <p className="text-xs text-slate-500 mt-1">Your deposits and withdrawals will appear in this ledger in real-time.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-[#EEF0F1] text-slate-500 font-extrabold uppercase tracking-wider">
                      <tr>
                        <th className="py-3.5 px-6">Type</th>
                        <th className="py-3.5 px-6">Reference ID</th>
                        <th className="py-3.5 px-6">Method / Gateway</th>
                        <th className="py-3.5 px-6">Date & Time</th>
                        <th className="py-3.5 px-6">Status</th>
                        <th className="py-3.5 px-6 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {filteredTransactions.map((tx, idx) => {
                        const isDeposit = tx.type === 'Deposit' || tx.amount > 0;
                        const isComplete = tx.status === 'Completed' || tx.status === 'Approved';
                        const isPending = tx.status === 'Pending' || tx.status === 'In Review' || tx.status === 'Pending Verification';
                        return (
                          <tr key={tx.id || idx} className="hover:bg-slate-50/70 transition">
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-2">
                                <div className={`w-7 h-7 rounded-[4px] flex items-center justify-center font-bold text-xs ${
                                  isDeposit ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-brand-red'
                                }`}>
                                  {isDeposit ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                                </div>
                                <span className="font-bold text-slate-900">{tx.type || (isDeposit ? 'Deposit' : 'Withdrawal')}</span>
                              </div>
                            </td>
                            <td className="py-4 px-6 font-mono text-slate-600">{tx.id || `TX-${idx + 101}`}</td>
                            <td className="py-4 px-6 text-slate-700">
                              <div>{tx.method || 'Online Transfer'}</div>
                              {tx.txHash && tx.txHash !== 'Provided via receipt' && (
                                <div className="text-[10px] font-mono text-slate-400 truncate max-w-[160px]">
                                  Ref: {tx.txHash}
                                </div>
                              )}
                            </td>
                            <td className="py-4 px-6 text-slate-500">{tx.date || 'Just now'}</td>
                            <td className="py-4 px-6">
                              <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                                isComplete
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : isPending
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}>
                                {isComplete ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                {tx.status || 'Pending'}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-right font-black text-sm">
                              <span className={isDeposit ? 'text-emerald-600' : 'text-brand-red'}>
                                {isDeposit ? '+' : '-'}${Math.abs(tx.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: MY PAYMENT METHODS (USER CHOSEN ONLY) ================= */}
        {activeTab === 'my_methods' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[4px] border border-[#DCDCE0] bg-white p-6">
              <div>
                <h2 className="text-[1.5rem] font-medium tracking-[-0.01em] text-[#131315]">My payment methods</h2>
                <p className="mt-1 text-[0.85rem] leading-6 text-[#54595E]">Add and manage your personal saved payment accounts for faster funding.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddMethodModalOpen(true)}
                className="flex cursor-pointer items-center gap-2 self-start rounded-[4px] bg-[#131315] px-4 py-2.5 text-[0.8rem] font-medium text-white transition hover:bg-[#2A2A2E] sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                Add Personal Method
              </button>
            </div>

            {/* List of user-added methods */}
            {userSavedMethods.length === 0 ? (
              <div className="bg-white rounded-[4px] border border-dashed border-slate-300 p-12 text-center">
                <CreditCard className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-[1.05rem] font-medium text-[#131315]">No personal payment methods added yet</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-6">
                  You have full control over your payment methods. Click "Add Personal Method" to save your personal bank account, Skrill wallet, credit card, or crypto address.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddMethodModalOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-[4px] bg-[#E4002E] px-5 py-2.5 text-[0.85rem] font-medium text-white transition hover:bg-[#C8001F]"
                >
                  <Plus className="w-4 h-4" />
                  Add Your First Payment Method
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {userSavedMethods.map((m) => (
                  <div key={m.id} className="bg-white rounded-[4px] p-6 border border-slate-200 shadow-xs relative flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <PaymentMethodBrandIcon id={m.brandIcon} className="w-10 h-7 rounded shadow-xs" />
                          <div>
                            <div className="text-sm font-bold text-slate-900">{m.name}</div>
                            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                              {m.type.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteUserMethod(m.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                          title="Delete payment method"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="bg-slate-50 p-3 rounded-[4px] border border-slate-200 text-xs font-mono text-slate-800 break-all select-all mb-3">
                        {m.detail}
                        {m.subDetail && (
                          <div className="text-[10px] font-sans text-slate-500 font-bold mt-1">
                            {m.subDetail}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                      <span>Saved on {m.addedAt}</span>
                      {m.type === 'card' ? (
                        <span className="text-[10px] font-semibold text-slate-400">Card deposits disabled</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMethodId(m.type === 'crypto' ? 'usdt_trc20' : m.type === 'ewallet' ? 'skrill' : 'bank_wire');
                            setActiveTab('add_funds');
                          }}
                          className="font-bold text-brand-red hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          Use to Deposit <ChevronRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal: Add Custom User Payment Method */}
      {isAddMethodModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
              <h3 className="text-base font-black text-slate-900">Add Personal Payment Method</h3>
              <button
                type="button"
                onClick={() => setIsAddMethodModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUserMethod} className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">
                  Method Category
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: 'card', label: 'Card' },
                    { id: 'bank', label: 'Bank Wire' },
                    { id: 'ewallet', label: 'Skrill/E-Wallet' },
                    { id: 'crypto', label: 'Crypto' }
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setNewMethodType(cat.id as any)}
                      className={`py-2 px-1 text-xs font-bold rounded-lg border transition cursor-pointer ${
                        newMethodType === cat.id
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">
                  Account Label / Nickname *
                </label>
                <input
                  type="text"
                  required
                  value={newMethodName}
                  onChange={(e) => setNewMethodName(e.target.value)}
                  placeholder={newMethodType === 'card' ? 'e.g. My Chase Debit Card' : newMethodType === 'bank' ? 'e.g. Personal Checking Wire' : newMethodType === 'ewallet' ? 'e.g. My Personal Skrill' : 'e.g. Ledger USDT TRC20'}
                  className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-brand-red"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">
                  {newMethodType === 'card' ? 'Card Number / Last 4 Digits' : newMethodType === 'bank' ? 'Account Number / IBAN' : newMethodType === 'ewallet' ? 'E-Wallet Email / ID' : 'Wallet Address'} *
                </label>
                <input
                  type="text"
                  required
                  value={newMethodIdentifier}
                  onChange={(e) => setNewMethodIdentifier(e.target.value)}
                  placeholder={newMethodType === 'card' ? '•••• •••• •••• 4242' : newMethodType === 'bank' ? 'IBAN or Account Number' : newMethodType === 'ewallet' ? 'skrill-email@gmail.com' : '0x... or TTH...'}
                  className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-900 outline-none focus:border-brand-red"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">
                  {newMethodType === 'bank' ? 'Bank Name & SWIFT' : newMethodType === 'crypto' ? 'Network (e.g. TRC20, ERC20)' : 'Additional Notes (Optional)'}
                </label>
                <input
                  type="text"
                  value={newMethodNetworkOrBank}
                  onChange={(e) => setNewMethodNetworkOrBank(e.target.value)}
                  placeholder={newMethodType === 'bank' ? 'e.g. Barclays Bank PLC - BARKGB22' : newMethodType === 'crypto' ? 'e.g. TRON Network (TRC20)' : 'e.g. Primary settlement method'}
                  className="w-full py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-brand-red"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddMethodModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-brand-red hover:bg-red-700 text-white font-bold text-xs uppercase tracking-wider rounded-xl cursor-pointer shadow-xs"
                >
                  Save Method
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
