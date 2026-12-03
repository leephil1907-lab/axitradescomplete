import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CreditCard, Banknote, Bitcoin, Wallet, DollarSign, ChevronRight, Check, AlertCircle, ArrowRight } from 'lucide-react';

export default function DepositPage({ showToast, displayCurrency, formatCurrency, convertFromUSD }: { showToast: any; displayCurrency?: string; formatCurrency?: (a: number) => string; convertFromUSD?: (a: number) => number }) {
  const [step, setStep] = useState(1);
  const [selectedAccount, setSelectedAccount] = useState('60332182');
  const [selectedMethod, setSelectedMethod] = useState('');
  const [amount, setAmount] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [status, setStatus] = useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [reference, setReference] = useState('');

  const accounts = [
    { id: '60332182', type: 'Standard', balance: 1250.50, currency: 'USD' },
    { id: '60332195', type: 'Pro', balance: 5000.00, currency: 'USD' },
    { id: '60332210', type: 'Standard', balance: 0.00, currency: 'USD' },
  ];

  const methods = [
    { id: 'card', name: 'Credit/Debit Card', icon: <CreditCard className="w-6 h-6" />, desc: 'Visa, Mastercard, Amex' },
    { id: 'bank', name: 'Bank Transfer', icon: <Banknote className="w-6 h-6" />, desc: 'Wire or local transfer' },
    { id: 'crypto', name: 'Crypto', icon: <Bitcoin className="w-6 h-6" />, desc: 'BTC, ETH, USDT, USDC' },
    { id: 'ewallet', name: 'E-Wallet', icon: <Wallet className="w-6 h-6" />, desc: 'Skrill, Neteller, PayPal' },
  ];

  const quickAmounts = [100, 250, 500, 1000, 2500, 5000];

  const handleDeposit = () => {
    setStatus('processing');
    setTimeout(() => {
      const ref = 'DEP-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      setReference(ref);
      setStatus('success');
      showToast('Deposit successful!', 'success');
    }, 2000);
  };

  const handleReset = () => {
    setStep(1);
    setSelectedMethod('');
    setAmount('');
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');
    setCardName('');
    setStatus('idle');
    setReference('');
  };

  const fmt = formatCurrency || ((a: number) => `$${a.toLocaleString()}`);

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-wider mb-2"><DollarSign className="w-4 h-4" /><span>Funds</span><ChevronRight className="w-3 h-3" /><span className="text-[#E61C3F]">Deposit</span></div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight">Deposit Funds</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Add funds to your trading account in a few simple steps.</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-8">
          {[1, 2, 3, 4, 5].map(s => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${step >= s ? 'bg-[#E61C3F] text-white' : 'bg-slate-200 text-slate-500'}`}>{step > s ? <Check className="w-4 h-4" /> : s}</div>
              {s < 5 && <div className={`h-1 flex-1 rounded-full transition-all ${step > s ? 'bg-[#E61C3F]' : 'bg-slate-200'}`} />}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>
            {/* Step 1: Account */}
            {step === 1 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Select Trading Account</h2>
                {accounts.map(acc => (
                  <button key={acc.id} onClick={() => setSelectedAccount(acc.id)} className={`w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all ${selectedAccount === acc.id ? 'border-[#E61C3F] bg-red-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                    <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center"><DollarSign className="w-5 h-5 text-slate-500" /></div><div><p className="font-bold text-slate-900 text-sm">Account #{acc.id}</p><p className="text-xs text-slate-500">{acc.type} • Balance: {fmt(acc.balance)}</p></div></div>
                    {selectedAccount === acc.id && <Check className="w-5 h-5 text-[#E61C3F]" />}
                  </button>
                ))}
                <button onClick={() => setStep(2)} className="w-full py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20">Continue <ArrowRight className="w-4 h-4 inline ml-1" /></button>
              </div>
            )}

            {/* Step 2: Method */}
            {step === 2 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Choose Payment Method</h2>
                <div className="grid grid-cols-2 gap-3">
                  {methods.map(m => (
                    <button key={m.id} onClick={() => setSelectedMethod(m.id)} className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${selectedMethod === m.id ? 'border-[#E61C3F] bg-red-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${selectedMethod === m.id ? 'bg-[#E61C3F] text-white' : 'bg-slate-100 text-slate-500'}`}>{m.icon}</div>
                      <p className="font-bold text-slate-900 text-sm">{m.name}</p>
                      <p className="text-xs text-slate-500">{m.desc}</p>
                    </button>
                  ))}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setStep(1)} className="flex-1 py-3 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all">Back</button>
                  <button onClick={() => selectedMethod && setStep(3)} disabled={!selectedMethod} className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed">Continue <ArrowRight className="w-4 h-4 inline ml-1" /></button>
                </div>
              </div>
            )}

            {/* Step 3: Amount */}
            {step === 3 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Enter Amount</h2>
                <div className="grid grid-cols-3 gap-2">
                  {quickAmounts.map(qa => (
                    <button key={qa} onClick={() => setAmount(qa.toString())} className={`py-2.5 rounded-xl text-sm font-bold transition-all ${amount === qa.toString() ? 'bg-[#E61C3F] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>${qa.toLocaleString()}</button>
                  ))}
                </div>
                <div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Or enter custom amount (USD)</label><input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" /></div>
                <div className="flex gap-3">
                  <button onClick={() => setStep(2)} className="flex-1 py-3 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all">Back</button>
                  <button onClick={() => amount && parseFloat(amount) > 0 && setStep(4)} disabled={!amount || parseFloat(amount) <= 0} className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed">Continue <ArrowRight className="w-4 h-4 inline ml-1" /></button>
                </div>
              </div>
            )}

            {/* Step 4: Details */}
            {step === 4 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Payment Details</h2>
                {selectedMethod === 'card' && (
                  <div className="space-y-3">
                    <div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Cardholder Name</label><input type="text" value={cardName} onChange={e => setCardName(e.target.value)} placeholder="Name on card" className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" /></div>
                    <div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Card Number</label><input type="text" value={cardNumber} onChange={e => setCardNumber(e.target.value)} placeholder="1234 5678 9012 3456" className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" /></div>
                    <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Expiry</label><input type="text" value={cardExpiry} onChange={e => setCardExpiry(e.target.value)} placeholder="MM/YY" className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" /></div><div><label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">CVV</label><input type="text" value={cardCvv} onChange={e => setCardCvv(e.target.value)} placeholder="123" className="w-full px-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" /></div></div>
                  </div>
                )}
                {selectedMethod !== 'card' && (
                  <div className="text-center py-8 text-slate-500"><p className="text-sm font-medium">You will be redirected to complete the payment via {methods.find(m => m.id === selectedMethod)?.name}.</p></div>
                )}
                <div className="flex gap-3">
                  <button onClick={() => setStep(3)} className="flex-1 py-3 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all">Back</button>
                  <button onClick={() => setStep(5)} className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20">Review <ArrowRight className="w-4 h-4 inline ml-1" /></button>
                </div>
              </div>
            )}

            {/* Step 5: Confirm */}
            {step === 5 && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
                <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Confirm Deposit</h2>
                <div className="space-y-3 bg-slate-50 rounded-xl p-4">
                  <div className="flex justify-between text-sm"><span className="text-slate-500 font-medium">Account</span><span className="font-bold text-slate-900">#{selectedAccount}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-slate-500 font-medium">Method</span><span className="font-bold text-slate-900">{methods.find(m => m.id === selectedMethod)?.name}</span></div>
                  <div className="flex justify-between text-sm"><span className="text-slate-500 font-medium">Amount</span><span className="font-bold text-slate-900 text-lg">{fmt(parseFloat(amount) || 0)}</span></div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setStep(4)} className="flex-1 py-3 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all">Back</button>
                  <button onClick={handleDeposit} disabled={status === 'processing'} className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 disabled:opacity-50">{status === 'processing' ? 'Processing...' : 'Confirm Deposit'}</button>
                </div>
              </div>
            )}

            {/* Step 6: Status */}
            {step === 6 || status === 'success' || status === 'error' ? (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-4">
                {status === 'success' && (
                  <>
                    <div className="w-16 h-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto"><Check className="w-8 h-8 text-emerald-600" /></div>
                    <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">Deposit Successful</h2>
                    <p className="text-sm text-slate-500">Your deposit of {fmt(parseFloat(amount) || 0)} has been processed.</p>
                    <p className="text-xs font-mono text-slate-400">Reference: {reference}</p>
                    <button onClick={handleReset} className="px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20">Make Another Deposit</button>
                  </>
                )}
                {status === 'error' && (
                  <>
                    <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto"><AlertCircle className="w-8 h-8 text-red-600" /></div>
                    <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">Deposit Failed</h2>
                    <p className="text-sm text-slate-500">Something went wrong. Please try again.</p>
                    <button onClick={handleReset} className="px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20">Try Again</button>
                  </>
                )}
                {status === 'processing' && (
                  <>
                    <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center mx-auto animate-pulse"><DollarSign className="w-8 h-8 text-blue-600" /></div>
                    <h2 className="text-xl font-black text-slate-900 uppercase tracking-tight">Processing...</h2>
                    <p className="text-sm text-slate-500">Please wait while we process your deposit.</p>
                  </>
                )}
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}