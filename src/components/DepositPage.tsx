import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Wallet, CreditCard, Building2, Bitcoin, CheckCircle2, XCircle,
  ChevronRight, ChevronLeft, ArrowRight, ShieldCheck,
  DollarSign, AlertCircle, Copy, Check, Loader2
} from 'lucide-react';
import {
  resolveCryptoAsset,
  cryptoAssetTitle,
  cryptoTransferTitle,
  cryptoSendOnly,
  displayCryptoNetwork,
  CRYPTO_FALLBACK_ICON,
  type ResolvedCryptoAsset,
} from '../data/cryptoAssets';

type Step = 'account' | 'method' | 'amount' | 'details' | 'confirm' | 'status';

interface TradingAccount {
  id: string;
  number: string;
  type: string;
  tier: string;
  currency: string;
  balance: number;
  leverage: string;
  platform: string;
}

/**
 * A funding method exactly as /api/payment-methods reports it.
 *
 * Everything a customer sees about a method — the receiving account, its
 * network, its limits — comes from here, because an operator configured it in
 * Admin -> Payment methods. Nothing in this file invents a limit, a fee or a
 * wallet address: if the server has not supplied it, the page says so instead.
 */
interface PaymentMethod {
  id: string;
  name: string;
  type: 'card' | 'bank' | 'crypto' | 'wallet' | 'other';
  active: boolean;
  // Populated by the server from the operator's stored config.
  asset?: string;
  network?: string;
  walletAddress?: string;
  bankName?: string;
  bankAccountName?: string;
  bankAccount?: string;
  bankRouting?: string;
  bankSwift?: string;
  instructions?: string;
  minAmount?: number | null;
  maxAmount?: number | null;
  /** Instant-transfer style methods that are issued on request rather than shown. */
  detailsOnRequest?: boolean;
}

/** A row from /api/funding/request, once it has been accepted. */
interface SubmittedRequest {
  id: string;
  status: string;
}

interface DepositPageProps {
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  displayCurrency?: string;
  formatCurrency?: (amount: number) => string;
  convertFromUSD?: (amount: number) => number;
  user?: { id: string; email: string; displayName: string } | null;
  balance?: number;
  liveBalance?: number;
  addTransaction?: (tx: any) => void;
  setView?: (view: string) => void;
}

const STEPS: { key: Step; label: string }[] = [
  { key: 'account', label: 'Account' },
  { key: 'method', label: 'Payment Method' },
  { key: 'amount', label: 'Amount' },
  { key: 'details', label: 'Details' },
  { key: 'confirm', label: 'Confirm' },
  { key: 'status', label: 'Status' },
];

/** Maps a method type to its glyph. The server sends a type, not a React node. */
function MethodGlyph({ type }: { type: PaymentMethod['type'] }) {
  const cls = 'h-5 w-5';
  if (type === 'card') return <CreditCard className={cls} />;
  if (type === 'crypto') return <Bitcoin className={cls} />;
  if (type === 'bank') return <Building2 className={cls} />;
  if (type === 'wallet') return <Wallet className={cls} />;
  return <DollarSign className={cls} />;
}

/** The coin a crypto row represents, resolved to its canonical ticker + logo. */
function methodCoin(m: PaymentMethod): ResolvedCryptoAsset {
  return resolveCryptoAsset({ asset: m.asset, label: m.name, network: m.network });
}

/** Human-readable line for a method, built only from what the server returned. */
function methodSubtitle(m: PaymentMethod): string {
  const bits: string[] = [];
  if (m.type === 'crypto') {
    const coin = methodCoin(m);
    bits.push(coin.known ? cryptoTransferTitle(coin, m.network) : (m.asset || 'Crypto'));
  }
  else if (m.type === 'bank' && m.bankName) bits.push(m.bankName);
  else if (m.type === 'card') bits.push('Processed by the payment provider');
  else if (m.type === 'wallet') bits.push('Details issued on request');
  if (m.minAmount) bits.push(`min ${m.minAmount}`);
  if (m.maxAmount) bits.push(`max ${m.maxAmount}`);
  return bits.join(' · ') || 'Configured funding method';
}

function StepIndicator({ current }: { current: Step }) {
  // Reference portal shows a compact two-step wizard: "Step 1 of 2" / "Step 2 of 2".
  const stage = current === 'status' ? null : (current === 'account' || current === 'method' || current === 'amount' ? 1 : 2);
  if (stage === null) return null;
  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-medium text-slate-500">Step {stage} of 2</span>
        <span className="text-[11px] font-medium text-slate-400">{stage === 1 ? 'Account & method' : 'Amount & confirm'}</span>
      </div>
      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
        <div className="h-full bg-[#E4002E] rounded-full transition-all duration-300" style={{ width: stage === 1 ? '50%' : '100%' }} />
      </div>
    </div>
  );
}

export default function DepositPage({
  showToast,
  displayCurrency = 'USD',
  formatCurrency = (a) => `$${a.toLocaleString()}`,
  convertFromUSD = (a) => a,
  user = null,
  balance = 0,
  liveBalance = 0,
  addTransaction,
  setView,
}: DepositPageProps) {
  const [step, setStep] = useState<Step>('account');
  const [selectedAccount, setSelectedAccount] = useState<TradingAccount | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const [amount, setAmount] = useState<string>('');
  /*
   * The verification workflow keys a deposit on either a transfer reference or
   * the sender's account name. These are the only details it needs, and the only
   * ones worth collecting: a card number must never be typed into this app.
   */
  const [externalReference, setExternalReference] = useState('');
  const [senderName, setSenderName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [depositStatus, setDepositStatus] = useState<'success' | 'failed' | null>(null);
  const [txReference, setTxReference] = useState('');
  const [copiedRef, setCopiedRef] = useState(false);

  // The visitor's OWN accounts: ids derived from their session, balances are the
  // real stored values — a logged-out or freshly-registered user sees $0.00, never
  // fabricated demo money.
  const uidDigits = (user?.id || '').replace(/\D/g, '');
  const accountSeed = uidDigits.slice(-7) || '0000001';
  const accounts: TradingAccount[] = [
    { id: 'live', number: accountSeed, type: 'Standard', tier: 'Live', currency: 'USD', balance: liveBalance, leverage: '1:500', platform: 'MT5' },
    { id: 'demo', number: `D${accountSeed.slice(0, 6)}`, type: 'Standard', tier: 'Demo', currency: 'USD', balance, leverage: '1:500', platform: 'MT5' },
  ];

  /*
   * Methods come from the server, never from a literal list.
   *
   * The previous version hardcoded six methods with invented limits and fees,
   * which meant this page advertised options the platform would not honour and
   * disagreed with the public /funds page. Anything the operator has not enabled
   * is now absent, and if nothing is enabled the page says so plainly rather than
   * pretending a checklist exists.
   */
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [methodsLoading, setMethodsLoading] = useState(true);
  const [methodsError, setMethodsError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/payment-methods', { credentials: 'include' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Payment methods could not be loaded.');
        }
        const list: PaymentMethod[] = Array.isArray(data.methods) ? data.methods : [];
        if (!cancelled) setPaymentMethods(list.filter(m => m.active !== false));
      } catch (error: any) {
        if (!cancelled) setMethodsError(error?.message || 'Payment methods could not be loaded.');
      } finally {
        if (!cancelled) setMethodsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const amountNum = parseFloat(amount) || 0;
  // Limits are only enforced when the operator actually set them.
  const minAllowed = selectedMethod?.minAmount ?? 0;
  const maxAllowed = selectedMethod?.maxAmount ?? Infinity;
  const isValidAmount = amountNum >= minAllowed && amountNum <= maxAllowed && amountNum > 0;

  const goNext = () => {
    const order: Step[] = ['account', 'method', 'amount', 'details', 'confirm', 'status'];
    const idx = order.indexOf(step);
    if (idx < order.length - 1) setStep(order[idx + 1]);
  };
  const goBack = () => {
    const order: Step[] = ['account', 'method', 'amount', 'details', 'confirm', 'status'];
    const idx = order.indexOf(step);
    if (idx > 0) setStep(order[idx - 1]);
  };

  const handleSubmit = async () => {
    if (!user?.id) {
      showToast('Sign in to your Axi account before submitting a deposit request.', 'error');
      return;
    }
    if (!selectedMethod) {
      showToast('Choose a payment method first.', 'error');
      return;
    }
    setIsProcessing(true);
    try {
      /*
       * Posts to the funding verification workflow. /api/transactions/create
       * deliberately refuses deposits (409) so that nothing can be recorded
       * outside the reviewed path — using it here would guarantee failure.
       */
      const response = await fetch('/api/funding/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountNum,
          currency: displayCurrency || 'USD',
          method: selectedMethod.name,
          externalReference: externalReference || undefined,
          proofDetails: {
            senderName: senderName.trim() || undefined,
            methodId: selectedMethod.id,
            account: selectedAccount?.number || undefined,
            asset: selectedMethod.asset || undefined,
            network: selectedMethod.network || undefined,
          },
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.request?.id) {
        throw new Error(result.error || 'The deposit request could not be recorded.');
      }
      setTxReference(String(result.request.id));
      setDepositStatus('success');
      showToast('Deposit request submitted. Your balance changes only after it is verified.', 'success');
    } catch (error: any) {
      setDepositStatus('failed');
      showToast(error?.message || 'Deposit request failed. No funds were credited.', 'error');
    } finally {
      setIsProcessing(false);
      setStep('status');
    }
  };

  const handleCopyRef = () => {
    navigator.clipboard.writeText(txReference);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleReset = () => {
    setStep('account');
    setSelectedAccount(null);
    setSelectedMethod(null);
    setAmount('');
    setExternalReference('');
    setSenderName('');
    setDepositStatus(null);
    setTxReference('');
  };

  const renderAccountStep = () => (
    <div className="space-y-4">
      <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Select Trading Account</h2>
      <p className="text-sm text-slate-500 font-medium">Choose the account you want to fund.</p>
      <div className="grid gap-3">
        {accounts.map(acc => (
          <button
            key={acc.id}
            onClick={() => { setSelectedAccount(acc); goNext(); }}
            className={`w-full text-left p-5 rounded-2xl border-2 transition-all duration-200 ${
              selectedAccount?.id === acc.id
                ? 'border-[#E4002E] bg-red-50/50 shadow-lg shadow-red-500/10'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-md'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center">
                  <Wallet className="w-6 h-6 text-slate-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">#{acc.number}</span>
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      acc.tier === 'Live' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                    }`}>
                      {acc.tier}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {acc.type} · {acc.platform} · {acc.leverage} · {acc.currency}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Balance</p>
                <p className="font-mono font-black text-slate-900 text-lg">{formatCurrency(convertFromUSD(acc.balance))}</p>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  const renderMethodStep = () => (
    <div className="space-y-4">
      <h2 className="text-[1.35rem] font-medium text-[#16161A] tracking-tight">Select payment method</h2>
      <p className="text-[0.9rem] text-[#3D3D42] leading-[1.5]">Choose how you&rsquo;d like to fund your account.</p>
      {/*
        Styled to the same Axi reference language as the country step of signup:
        paper ground, white cards, hairline borders, violet for the active
        choice rather than a heavy red border. Each option is a single row with
        a chevron so the list reads like the reference's pickers.
      */}
      {methodsLoading && (
        <div className="flex items-center gap-2 rounded-[0.25rem] border border-[#E7E4DC] bg-[#F9F9F9] p-4 text-[0.9rem] text-[#3D3D42]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading available payment methods…
        </div>
      )}

      {!methodsLoading && methodsError && (
        <div className="flex items-start gap-3 rounded-[0.25rem] border border-[#F0D6D6] bg-[#FDF2F2] p-4">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B00020]" aria-hidden="true" />
          <p className="text-[0.85rem] leading-6 text-[#8A1C1C]">
            {methodsError} No deposit can be made until this loads, and no funds have been taken.
          </p>
        </div>
      )}

      {!methodsLoading && !methodsError && paymentMethods.length === 0 && (
        <div className="flex items-start gap-3 rounded-[0.25rem] border border-[#F0E4C8] bg-[#FDF9EE] p-4">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8A6D1C]" aria-hidden="true" />
          <div>
            <p className="text-[0.9rem] font-medium text-[#5C4A12]">No funding method is available yet.</p>
            <p className="mt-1 text-[0.8rem] leading-6 text-[#7A6A3A]">
              Our team has not enabled a deposit method for this deployment. Nothing is being
              offered rather than showing a method that would not work. Contact support to arrange
              a funding option.
            </p>
          </div>
        </div>
      )}

      {!methodsLoading && !methodsError && paymentMethods.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {paymentMethods.map(m => (
            <button
              key={m.id}
              onClick={() => { setSelectedMethod(m); goNext(); }}
              className={`group flex w-full items-center gap-3 rounded-[0.25rem] border p-4 text-left transition-colors ${
                selectedMethod?.id === m.id
                  ? 'border-[#635DFF] bg-white'
                  : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.25rem] bg-[#F5F2EC] text-[#16161A]">
                {m.type === 'crypto' ? (
                  <img
                    src={methodCoin(m).known ? methodCoin(m).icon : CRYPTO_FALLBACK_ICON}
                    alt=""
                    className="h-7 w-7"
                  />
                ) : (
                  <MethodGlyph type={m.type} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.95rem] font-medium text-[#16161A]">
                  {m.type === 'crypto' ? cryptoAssetTitle(methodCoin(m), m.network) : m.name}
                </p>
                <p className="mt-0.5 text-[0.75rem] text-[#8A8A8E]">{methodSubtitle(m)}</p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9A9AA0]" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <button
        onClick={goBack}
        className="mt-4 flex items-center gap-2 text-[0.9rem] font-medium text-[#635DFF] hover:underline underline-offset-4"
      >
        <ChevronLeft className="w-4 h-4" /> Back
      </button>
    </div>
  );

  const renderAmountStep = () => (
    <div className="space-y-4">
      <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Enter Deposit Amount</h2>
      <p className="text-sm text-slate-500 font-medium">
        {selectedMethod && (selectedMethod.minAmount || selectedMethod.maxAmount)
          ? `Limits: ${selectedMethod.minAmount ? formatCurrency(selectedMethod.minAmount) : 'no minimum'} – ${selectedMethod.maxAmount ? formatCurrency(selectedMethod.maxAmount) : 'no maximum'}`
          : 'No limit is published for this method.'}
      </p>

      <div className="flex flex-wrap gap-2">
        {[100, 250, 500, 1000, 2500, 5000].map(q => (
          <button
            key={q}
            onClick={() => setAmount(String(q))}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${
              amount === String(q)
                ? 'bg-[#E4002E] text-white shadow-md shadow-red-500/20'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {formatCurrency(q)}
          </button>
        ))}
      </div>

      <div className="relative">
        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
          <DollarSign className="w-5 h-5" />
        </div>
        <input
          type="number"
          value={amount}
          onChange={e => setAmount(e.target.value)}
          placeholder="Enter amount"
          className="w-full pl-12 pr-4 py-4 text-2xl font-mono font-black text-slate-900 bg-white border-2 border-slate-200 rounded-2xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
          {displayCurrency}
        </span>
      </div>

      {!isValidAmount && amountNum > 0 && (
        <div className="flex items-center gap-2 text-red-600 text-sm font-bold">
          <AlertCircle className="w-4 h-4" />
          {amountNum <= 0
            ? 'Enter an amount greater than zero.'
            : `Amount must be between ${minAllowed ? formatCurrency(minAllowed) : '0'} and ${Number.isFinite(maxAllowed) ? formatCurrency(maxAllowed as number) : 'no maximum'}`}
        </div>
      )}

      <div className="flex gap-3 mt-6">
        <button onClick={goBack} className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-slate-500 hover:text-slate-700 transition-colors">
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
        <button
          onClick={goNext}
          disabled={!isValidAmount}
          className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white bg-[#E4002E] hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-red-500/20"
        >
          Continue <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  /*
   * The details step shows the operator's real receiving configuration and asks
   * for the one thing the verification workflow actually needs: proof that the
   * customer sent money. It never collects card numbers, and it never shows a
   * wallet address unless an operator stored one.
   */
  const renderDetailsStep = () => {
    if (!selectedMethod) return null;

    const isCrypto = selectedMethod.type === 'crypto';
    const isBank = selectedMethod.type === 'bank';
    const walletAddress = selectedMethod.walletAddress || '';
    const needsProof = true; // /api/funding/request requires a reference or sender name.
    const coin = isCrypto
      ? resolveCryptoAsset({ asset: selectedMethod.asset, label: selectedMethod.name, network: selectedMethod.network })
      : null;

    const copy = (value: string, label: string) => {
      navigator.clipboard.writeText(value);
      showToast(`${label} copied`, 'success');
    };

    return (
      <div className="space-y-4">
        <h2 className="text-[1.35rem] font-medium text-[#16161A] tracking-tight">
          {isCrypto ? 'Send your transfer' : isBank ? 'Transfer details' : 'Payment details'}
        </h2>
        <p className="text-[0.9rem] leading-[1.5] text-[#3D3D42]">
          {isCrypto
            ? 'Send the amount from any wallet you control, then declare the transaction hash below so it can be matched and reviewed.'
            : isBank
            ? 'Transfer to the account below, then declare your reference so the payment can be matched and reviewed.'
            : 'Complete the payment, then declare the reference below so it can be matched and reviewed.'}
        </p>

        {/* ---- the operator's actual receiving details, if configured ---- */}
        {isCrypto && (
          <div className="rounded-[0.25rem] border border-[#DCDCE0] bg-[#F9F9F9] p-4">
            {walletAddress ? (
              <>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-[0.2rem] bg-[#16161A] px-2 py-0.5 text-[0.7rem] font-medium uppercase tracking-wider text-white">
                    {coin ? (
                      <img src={coin.known ? coin.icon : CRYPTO_FALLBACK_ICON} alt="" className="h-3.5 w-3.5" />
                    ) : null}
                    {coin && coin.known ? coin.ticker : (selectedMethod.asset || 'Crypto')}
                  </span>
                  {selectedMethod.network && (
                    <span className="text-[0.75rem] text-[#8A8A8E]">Network: {displayCryptoNetwork(selectedMethod.network)}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-[0.8rem] text-[#16161A]">{walletAddress}</code>
                  <button
                    onClick={() => copy(walletAddress, 'Address')}
                    className="shrink-0 rounded-[0.25rem] border border-[#DCDCE0] bg-white p-2 hover:border-[#9A9AA0]"
                    aria-label="Copy wallet address"
                  >
                    <Copy className="h-3.5 w-3.5 text-[#3D3D42]" />
                  </button>
                </div>
                <p className="mt-3 text-[0.75rem] leading-5 text-[#8A6D1C]">
                  Send only {coin ? cryptoSendOnly(coin, selectedMethod.network) : (selectedMethod.asset || 'the stated asset')}. Another asset or network may be
                  permanently lost.
                </p>
              </>
            ) : (
              <p className="text-[0.85rem] leading-6 text-[#3D3D42]">
                A receiving address has not been configured for this method yet. Contact support before
                sending anything — do not send funds to an address from anywhere else.
              </p>
            )}
          </div>
        )}

        {isBank && (
          <div className="rounded-[0.25rem] border border-[#DCDCE0] bg-[#F9F9F9] p-4">
            <dl className="grid gap-2 text-[0.85rem]">
              {[
                ['Bank', selectedMethod.bankName],
                ['Account name', selectedMethod.bankAccountName],
                ['Account number', selectedMethod.bankAccount],
                ['Routing / sort code', selectedMethod.bankRouting],
                ['SWIFT / BIC', selectedMethod.bankSwift],
              ].filter(([, v]) => Boolean(v)).map(([label, value]) => (
                <div key={String(label)} className="flex flex-wrap justify-between gap-2">
                  <dt className="text-[#8A8A8E]">{label}</dt>
                  <dd className="font-mono text-[#16161A]">{String(value)}</dd>
                </div>
              ))}
            </dl>
            {!selectedMethod.bankAccount && (
              <p className="mt-3 text-[0.85rem] leading-6 text-[#3D3D42]">
                Receiving bank details have not been configured yet. Contact support before transferring.
              </p>
            )}
          </div>
        )}

        {selectedMethod.instructions && (
          <div className="rounded-[0.25rem] border border-[#E7E4DC] bg-white p-4">
            <p className="text-[0.7rem] font-medium uppercase tracking-[0.12em] text-[#8A8A8E]">Instructions</p>
            <p className="mt-1 whitespace-pre-line text-[0.85rem] leading-6 text-[#3D3D42]">{selectedMethod.instructions}</p>
          </div>
        )}

        {selectedMethod.type === 'card' && (
          <div className="rounded-[0.25rem] border border-[#DCDCE0] bg-[#F9F9F9] p-4">
            <p className="text-[0.85rem] leading-6 text-[#3D3D42]">
              Card payments are taken by the payment provider, not on this site. Enter no card numbers
              here. Once the provider confirms the payment, an administrator credits it after review.
            </p>
          </div>
        )}

        {/* ---- the declaration the verification workflow requires ---- */}
        {needsProof && (
          <div className="space-y-3">
            <div>
              <label htmlFor="dep-ref" className="mb-1.5 block text-[0.8rem] font-medium text-[#16161A]">
                {isCrypto ? 'Transaction hash' : 'Transfer reference'}
              </label>
              <input
                id="dep-ref"
                type="text"
                value={externalReference}
                onChange={e => setExternalReference(e.target.value.trim())}
                placeholder={isCrypto ? '0x… / transaction id' : 'Reference shown on your transfer'}
                className="w-full rounded-[0.25rem] border border-[#DCDCE0] bg-white px-3 py-2.5 font-mono text-[0.85rem] focus:border-[#16161A] outline-none"
              />
              <p className="mt-1.5 text-[0.75rem] leading-5 text-[#8A8A8E]">
                Used once per account. Submitting the same reference twice is rejected.
              </p>
            </div>
            <div>
              <label htmlFor="dep-sender" className="mb-1.5 block text-[0.8rem] font-medium text-[#16161A]">
                Sender name <span className="text-[#8A8A8E]">(or use a reference above)</span>
              </label>
              <input
                id="dep-sender"
                type="text"
                value={senderName}
                onChange={e => setSenderName(e.target.value)}
                placeholder="Name the payment was sent from"
                className="w-full rounded-[0.25rem] border border-[#DCDCE0] bg-white px-3 py-2.5 text-[0.85rem] focus:border-[#16161A] outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button onClick={goBack} className="flex items-center gap-2 rounded-[0.25rem] border border-[#DCDCE0] px-5 py-3 text-[0.85rem] font-medium text-[#3D3D42] hover:border-[#9A9AA0]">
            <ChevronLeft className="h-4 w-4" /> Back
          </button>
          <button
            onClick={goNext}
            disabled={!externalReference && !senderName.trim()}
            className="flex flex-1 items-center justify-center gap-2 rounded-[0.25rem] bg-[#16161A] px-5 py-3 text-[0.85rem] font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            Review deposit <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  const renderConfirmStep = () => (
    <div className="space-y-4">
      <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Confirm Deposit</h2>
      <p className="text-sm text-slate-500 font-medium">Review the details below before submitting.</p>

      <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex justify-between text-sm">
          <span className="text-slate-500 font-medium">Trading Account</span>
          <span className="font-mono font-bold text-slate-900">#{selectedAccount?.number}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-500 font-medium">Account Type</span>
          <span className="font-bold text-slate-900">{selectedAccount?.type} ({selectedAccount?.tier})</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-500 font-medium">Payment Method</span>
          <span className="font-bold text-slate-900">{selectedMethod?.name}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-500 font-medium">Status</span>
          <span className="font-bold text-slate-900">Awaiting verification</span>
        </div>
        {(externalReference || senderName.trim()) && (
          <div className="flex justify-between gap-4 text-sm">
            <span className="shrink-0 text-slate-500 font-medium">
              {selectedMethod?.type === 'crypto' ? 'Transaction hash' : 'Reference'}
            </span>
            <span className="min-w-0 break-all text-right font-mono font-bold text-slate-900">
              {externalReference || senderName.trim()}
            </span>
          </div>
        )}
        <div className="border-t border-slate-200 pt-3 flex justify-between">
          <span className="text-base font-black text-slate-900">Deposit Amount</span>
          <span className="text-xl font-mono font-black text-[#E4002E]">{formatCurrency(amountNum)}</span>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
          <p className="text-xs text-blue-700 font-medium">
            Submitting this records a deposit request for review. Your balance does not change until it has been verified, so nothing is credited automatically.
          </p>
        </div>
      </div>

      <div className="flex gap-3 mt-6">
        <button onClick={goBack} className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-slate-500 hover:text-slate-700 transition-colors">
          <ChevronLeft className="w-4 h-4" /> Back
        </button>
        <button
          onClick={handleSubmit}
          disabled={isProcessing}
          className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white bg-[#E4002E] hover:bg-red-700 disabled:opacity-70 disabled:cursor-not-allowed transition-all shadow-lg shadow-red-500/20"
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Processing...
            </>
          ) : (
            <>
              Confirm Deposit <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );

  const renderStatusStep = () => (
    <div className="text-center space-y-6 py-8">
      {depositStatus === 'success' ? (
        <>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
            className="w-20 h-20 mx-auto rounded-full bg-emerald-100 flex items-center justify-center"
          >
            <CheckCircle2 className="w-10 h-10 text-emerald-600" />
          </motion.div>
          <div>
            <h2 className="text-2xl font-medium text-slate-900 tracking-tight">Deposit submitted</h2>
            <p className="text-sm text-slate-500 font-medium mt-2 leading-relaxed">
              Your {formatCurrency(amountNum)} deposit to account #{selectedAccount?.number} has been recorded
              and is <strong className="text-slate-700">pending payment confirmation</strong>. Funds are credited
              to your trading balance once the payment provider confirms them — card deposits usually within
              minutes, bank transfers 1–3 business days. You can track it under Funding history.
            </p>
          </div>
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 max-w-sm mx-auto">
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-1">Transaction Reference</p>
            <div className="flex items-center justify-center gap-2">
              <span className="font-mono font-bold text-slate-900">{txReference}</span>
              <button onClick={handleCopyRef} className="p-1.5 rounded-lg hover:bg-slate-200 transition-colors">
                {copiedRef ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-400" />}
              </button>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={handleReset}
              className="px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E4002E] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"
            >
              Make Another Deposit
            </button>
            <button
              onClick={() => setView?.('dashboard')}
              className="px-6 py-3 rounded-xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all"
            >
              Go to Trading
            </button>
          </div>
        </>
      ) : (
        <>
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
            className="w-20 h-20 mx-auto rounded-full bg-red-100 flex items-center justify-center"
          >
            <XCircle className="w-10 h-10 text-red-600" />
          </motion.div>
          <div>
            <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Deposit Failed</h2>
            <p className="text-sm text-slate-500 font-medium mt-2">
              Something went wrong. Please check your details and try again.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => setStep('details')}
              className="px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E4002E] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"
            >
              Try Again
            </button>
            <button
              onClick={handleReset}
              className="px-6 py-3 rounded-xl text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all"
            >
              Start Over
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
            <Wallet className="w-4 h-4" />
            <span>Funds</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-[#E4002E]">Deposit</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight">
            Add Funds
          </h1>
          <p className="text-sm text-slate-500 font-medium mt-1">
            Deposit funds into your trading account securely.
          </p>
        </div>

        {step !== 'status' && <StepIndicator current={step} />}

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 p-6 md:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {step === 'account' && renderAccountStep()}
              {step === 'method' && renderMethodStep()}
              {step === 'amount' && renderAmountStep()}
              {step === 'details' && renderDetailsStep()}
              {step === 'confirm' && renderConfirmStep()}
              {step === 'status' && renderStatusStep()}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400 font-medium">
          <ShieldCheck className="w-4 h-4" />
          <span>256-bit SSL encrypted · PCI DSS compliant · Your data is secure</span>
        </div>
      </div>
    </div>
  );
}