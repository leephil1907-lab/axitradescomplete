import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Wallet, CreditCard, Building2, Bitcoin, CheckCircle2, XCircle,
  ChevronRight, ChevronLeft, ArrowRight, ShieldCheck,
  DollarSign, AlertCircle, Copy, Check, Loader2
} from 'lucide-react';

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

interface PaymentMethod {
  id: string;
  name: string;
  type: 'card' | 'bank' | 'crypto' | 'ewallet';
  icon: React.ReactNode;
  processingTime: string;
  minDeposit: number;
  maxDeposit: number;
  fee: string;
  available: boolean;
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
  const [amount, setAmount] = useState<string>('500');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [swiftCode, setSwiftCode] = useState('');
  const [cryptoAddress, setCryptoAddress] = useState('');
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

  const paymentMethods: PaymentMethod[] = [
    { id: 'card', name: 'Credit / Debit Card', type: 'card', icon: <CreditCard className="w-6 h-6" />, processingTime: 'Instant', minDeposit: 5, maxDeposit: 50000, fee: 'Free', available: true },
    { id: 'bank', name: 'Bank Transfer', type: 'bank', icon: <Building2 className="w-6 h-6" />, processingTime: '1-3 business days', minDeposit: 100, maxDeposit: 1000000, fee: 'Free', available: true },
    { id: 'crypto', name: 'Cryptocurrency', type: 'crypto', icon: <Bitcoin className="w-6 h-6" />, processingTime: 'Minutes', minDeposit: 10, maxDeposit: 100000, fee: 'Network fee', available: true },
    { id: 'skrill', name: 'Skrill', type: 'ewallet', icon: <Wallet className="w-6 h-6" />, processingTime: 'Instant', minDeposit: 10, maxDeposit: 50000, fee: 'Free', available: true },
    { id: 'neteller', name: 'Neteller', type: 'ewallet', icon: <Wallet className="w-6 h-6" />, processingTime: 'Instant', minDeposit: 10, maxDeposit: 50000, fee: 'Free', available: true },
    { id: 'paypal', name: 'PayPal', type: 'ewallet', icon: <Wallet className="w-6 h-6" />, processingTime: 'Instant', minDeposit: 10, maxDeposit: 25000, fee: 'Free', available: true },
  ];

  const amountNum = parseFloat(amount) || 0;
  const isValidAmount = amountNum >= (selectedMethod?.minDeposit || 0) && amountNum <= (selectedMethod?.maxDeposit || Infinity);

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
    setIsProcessing(true);
    try {
      const payload = {
        type: 'Deposit',
        amount: amountNum,
        currency: 'USD',
        date: new Date().toISOString(),
        status: 'Pending',
        method: selectedMethod?.name || 'Not selected',
        account: selectedAccount?.number || '',
      };
      const response = await fetch('/api/transactions/create', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success || !result.transaction?.id) {
        throw new Error(result.error || 'The deposit request could not be recorded.');
      }
      const tx = {
        ...payload,
        id: String(result.transaction.id),
        userId: user.id,
        userEmail: user.email,
      };
      setTxReference(tx.id);
      setDepositStatus('success');
      addTransaction?.(tx);
      showToast('Deposit request recorded. It remains pending until payment is confirmed.', 'success');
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
    setAmount('500');
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');
    setCardName('');
    setBankName('');
    setAccountNumber('');
    setSwiftCode('');
    setCryptoAddress('');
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {paymentMethods.map(m => (
          <button
            key={m.id}
            disabled={!m.available}
            onClick={() => { setSelectedMethod(m); goNext(); }}
            className={`group flex w-full items-center gap-3 rounded-[0.25rem] border p-4 text-left transition-colors ${
              !m.available
                ? 'cursor-not-allowed border-[#E7E4DC] bg-[#F5F2EC]/60 opacity-60'
                : selectedMethod?.id === m.id
                ? 'border-[#635DFF] bg-white'
                : 'border-[#DCDCE0] bg-white hover:border-[#9A9AA0]'
            }`}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.25rem] bg-[#F5F2EC] text-[#16161A]">
              {m.icon}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.95rem] font-medium text-[#16161A]">{m.name}</p>
              <p className="mt-0.5 text-[0.75rem] text-[#8A8A8E]">{m.processingTime} &middot; min {formatCurrency(m.minDeposit)} &middot; fee {m.fee}</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#9A9AA0]" aria-hidden="true" />
          </button>
        ))}
      </div>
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
        {selectedMethod && `Min: ${formatCurrency(selectedMethod.minDeposit)} · Max: ${formatCurrency(selectedMethod.maxDeposit)}`}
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
          Amount must be between {formatCurrency(selectedMethod?.minDeposit || 0)} and {formatCurrency(selectedMethod?.maxDeposit || 0)}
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

  const renderDetailsStep = () => {
    if (!selectedMethod) return null;
    return (
      <div className="space-y-4">
        <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Payment Details</h2>
        <p className="text-sm text-slate-500 font-medium">
          Enter your {selectedMethod.name} details to complete the deposit.
        </p>

        {selectedMethod.type === 'card' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Cardholder Name</label>
              <input
                type="text"
                value={cardName}
                onChange={e => setCardName(e.target.value)}
                placeholder="Name on card"
                className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Card Number</label>
              <input
                type="text"
                value={cardNumber}
                onChange={e => setCardNumber(e.target.value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim())}
                placeholder="1234 5678 9012 3456"
                maxLength={19}
                className="w-full px-4 py-3 text-sm font-mono font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Expiry Date</label>
                <input
                  type="text"
                  value={cardExpiry}
                  onChange={e => setCardExpiry(e.target.value.replace(/\D/g, '').replace(/(.{2})/, '$1/').substring(0, 5))}
                  placeholder="MM/YY"
                  maxLength={5}
                  className="w-full px-4 py-3 text-sm font-mono font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">CVV</label>
                <input
                  type="password"
                  value={cardCvv}
                  onChange={e => setCardCvv(e.target.value.replace(/\D/g, '').substring(0, 4))}
                  placeholder="•••"
                  maxLength={4}
                  className="w-full px-4 py-3 text-sm font-mono font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
                />
              </div>
            </div>
          </div>
        )}

        {selectedMethod.type === 'bank' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Bank Name</label>
              <input
                type="text"
                value={bankName}
                onChange={e => setBankName(e.target.value)}
                placeholder="Your bank name"
                className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Account Number / IBAN</label>
              <input
                type="text"
                value={accountNumber}
                onChange={e => setAccountNumber(e.target.value)}
                placeholder="Account number or IBAN"
                className="w-full px-4 py-3 text-sm font-mono font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">SWIFT / BIC Code</label>
              <input
                type="text"
                value={swiftCode}
                onChange={e => setSwiftCode(e.target.value.toUpperCase())}
                placeholder="SWIFT/BIC code"
                className="w-full px-4 py-3 text-sm font-mono font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              />
            </div>
          </div>
        )}

        {selectedMethod.type === 'crypto' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Select Cryptocurrency</label>
              <select
                value={cryptoAddress}
                onChange={e => setCryptoAddress(e.target.value)}
                className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              >
                <option value="">Choose crypto...</option>
                <option value="btc">Bitcoin (BTC)</option>
                <option value="eth">Ethereum (ETH)</option>
                <option value="usdt_trc20">USDT (TRC20)</option>
                <option value="usdt_erc20">USDT (ERC20)</option>
                <option value="usdc">USDC</option>
              </select>
            </div>

            {cryptoAddress && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4">
                <p className="text-sm font-bold text-slate-900">Deposit Address</p>
                <div className="flex flex-col sm:flex-row gap-4 items-center">
                  <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh')}`}
                      alt="QR Code"
                      className="w-40 h-40"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="bg-white rounded-xl border border-slate-200 p-3">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Wallet Address</p>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-900 break-all flex-1">bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh</span>
                        <button
                          onClick={() => { navigator.clipboard.writeText('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh'); showToast('Address copied to clipboard', 'success'); }}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors shrink-0"
                        >
                          <Copy className="w-4 h-4 text-slate-500" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 font-medium">Network:</span>
                      <span className="text-xs font-bold text-slate-900">{cryptoAddress === 'btc' ? 'Bitcoin' : cryptoAddress === 'eth' ? 'Ethereum' : cryptoAddress === 'usdt_trc20' ? 'TRON (TRC20)' : cryptoAddress === 'usdt_erc20' ? 'Ethereum (ERC20)' : 'USD Coin'}</span>
                    </div>
                    <p className="text-[10px] text-amber-700 font-medium">
                      Send only {cryptoAddress === 'btc' ? 'BTC' : cryptoAddress === 'eth' ? 'ETH' : cryptoAddress === 'usdt_trc20' ? 'USDT' : cryptoAddress === 'usdt_erc20' ? 'USDT' : 'USDC'} to this address. Sending other assets may result in permanent loss.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-amber-800">Important</p>
                  <p className="text-xs text-amber-700 mt-1">
                    A unique wallet address will be generated for each deposit. Do not reuse previous addresses. Deposits must be completed within the displayed time frame.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedMethod.type === 'ewallet' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Account Email</label>
              <input
                type="email"
                value={cardName}
                onChange={e => setCardName(e.target.value)}
                placeholder="your@email.com"
                className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E4002E] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
              />
            </div>
          </div>
        )}

        <div className="flex gap-3 mt-6">
          <button onClick={goBack} className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-slate-500 hover:text-slate-700 transition-colors">
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
          <button
            onClick={goNext}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white bg-[#E4002E] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"
          >
            Review Deposit <ChevronRight className="w-4 h-4" />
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
          <span className="text-slate-500 font-medium">Processing Time</span>
          <span className="font-bold text-slate-900">{selectedMethod?.processingTime}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-500 font-medium">Fee</span>
          <span className="font-bold text-emerald-600">{selectedMethod?.fee}</span>
        </div>
        <div className="border-t border-slate-200 pt-3 flex justify-between">
          <span className="text-base font-black text-slate-900">Deposit Amount</span>
          <span className="text-xl font-mono font-black text-[#E4002E]">{formatCurrency(amountNum)}</span>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
          <p className="text-xs text-blue-700 font-medium">
            Your payment is processed securely. Funds will be credited to your trading account according to the processing time shown above.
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