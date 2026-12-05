import React, { useState, useEffect } from 'react';
import AssetBrandLogo from './AssetBrandLogo';
import MarketSessionsTracker from './MarketSessionsTracker';
import { MarketQuote, TradeOrder, ClosedPosition, PriceAlert, ViewType } from '../types';
import { subscribePaymentConfig } from '../services/paymentConfigService';
import { authHeaders } from '../utils/authHeaders';
import RechartsCandlestickChart from './RechartsCandlestickChart';
import TradingViewWidget from './TradingViewWidget';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Bell, AlertTriangle, X, Plus, ShieldAlert, ShieldCheck, CheckCircle2, RefreshCw, Zap, ArrowRight, CreditCard, Lock, Info, AlertOctagon, Send, ArrowLeftRight, Repeat, TrendingUp, TrendingDown, DollarSign, Wallet, PlayCircle, Sparkles, Gem, Building2, Cpu, Activity } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts';

/** Real history sparkline for the marketing overview (uses q.history, not synthetic points). */
const HistorySpark = ({ history, positive }: { history: number[]; positive: boolean }) => {
  if (!history || history.length < 2) return null;
  const pts = history.slice(-48);
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const path = pts.map((v, i) => {
    const x = (i / (pts.length - 1)) * 100;
    const y = 28 - ((v - min) / range) * 26 - 1;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="w-16 h-7 shrink-0" aria-hidden="true">
      <polyline points={path} fill="none" stroke={positive ? '#12B76A' : '#E3000F'} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
};

const OVERVIEW_CATEGORIES = [
  { key: 'FX', label: 'Forex', icon: DollarSign, note: 'Major, minor and exotic pairs' },
  { key: 'Indices', label: 'Indices', icon: TrendingUp, note: 'US30, US500, NAS100 and more' },
  { key: 'Commodities', label: 'Commodities', icon: Gem, note: 'Gold, silver, oil and gas' },
  { key: 'Shares', label: 'Shares', icon: Building2, note: 'Blue-chip equity CFDs' },
  { key: 'Crypto', label: 'Crypto', icon: Cpu, note: 'BTC, ETH and major tokens' },
] as const;

const OVERVIEW_SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'US500', 'XAUUSD', 'BTCUSD'];

const MiniQuoteChart = ({ price, change }: { price: number; change: number; symbol: string }) => {
  const isPositive = change >= 0;
  const factor = isPositive ? 0.0015 : -0.0015;

  const data = [
    { tick: 1, val: price * (1 - factor * 2) },
    { tick: 2, val: price * (1 - factor * 1.3 + (isPositive ? -0.0003 : 0.0003)) },
    { tick: 3, val: price * (1 - factor * 0.8) },
    { tick: 4, val: price * (1 - factor * 0.3 + (isPositive ? 0.0002 : -0.0002)) },
    { tick: 5, val: price }
  ];

  const strokeColor = isPositive ? '#10b981' : '#E3000F';

  return (
    <div className="w-16 h-7 shrink-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
          <YAxis domain={['dataMin', 'dataMax']} hide />
          <Line
            type="monotone"
            dataKey="val"
            stroke={strokeColor}
            strokeWidth={1.8}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

const SentimentGauge = ({ symbol, longPercent }: { symbol: string, longPercent: number }) => {
  const shortPercent = 100 - longPercent;
  const radius = 60;
  const circumference = Math.PI * radius;
  const dashoffset = circumference - (longPercent / 100) * circumference;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm w-full">
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-4 w-full text-left">Indicative sentiment · model estimate</div>
      <div className="flex flex-col items-center">
        <div className="relative w-40 h-20 overflow-hidden mb-2">
          <svg className="w-full h-full" viewBox="0 0 140 70">
            <path
              d="M 10 65 A 60 60 0 0 1 130 65"
              fill="none"
              stroke="#f43f5e"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              d="M 10 65 A 60 60 0 0 1 130 65"
              fill="none"
              stroke="#10b981"
              strokeWidth="12"
              strokeDasharray={circumference}
              strokeDashoffset={dashoffset}
              strokeLinecap="round"
              className="transition-all duration-1000 ease-out"
            />
          </svg>
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 flex flex-col items-center mb-1">
            <span className="text-2xl font-black text-slate-900">{longPercent}%</span>
          </div>
        </div>
        <div className="w-full flex justify-between mt-2 text-[10px] font-bold">
          <div className="flex flex-col items-start">
            <span className="text-brand-red">{shortPercent}%</span>
            <span className="text-slate-400 uppercase tracking-wider">Short</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-emerald-500">{longPercent}%</span>
            <span className="text-slate-400 uppercase tracking-wider">Long</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const getAssetSentiment = (symbol: string, change: number) => {
  let hash = 0;
  for (let i = 0; i < symbol.length; i++) {
    hash = symbol.charCodeAt(i) + ((hash << 5) - hash);
  }
  const baseLong = 52 + (Math.abs(hash) % 31) - 15 + Math.round((change || 0) * 12);
  const longPercent = Math.min(88, Math.max(18, baseLong));
  const shortPercent = 100 - longPercent;
  return { longPercent, shortPercent };
};

const ManageAlertsModal = ({ 
  isOpen, 
  onClose, 
  symbol, 
  currentPrice 
}: { 
  isOpen: boolean, 
  onClose: () => void, 
  symbol: string, 
  currentPrice: number 
}) => {
  const [alerts, setAlerts] = useState([
    { id: '1', price: currentPrice * 1.005, condition: 'Above' },
    { id: '2', price: currentPrice * 0.995, condition: 'Below' }
  ]);
  const [newPrice, setNewPrice] = useState('');
  
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl"
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-brand-yellow" />
            Manage Alerts
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full transition cursor-pointer">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="space-y-4 mb-6">
          {alerts.map(a => (
            <div key={a.id} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase">{symbol} • {a.condition}</span>
                <div className="font-black text-slate-900">{a.price.toFixed(5)}</div>
              </div>
              <button onClick={() => setAlerts(alerts.filter(x => x.id !== a.id))} className="text-slate-400 hover:text-brand-red p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
          {alerts.length === 0 && (
            <div className="text-center p-4 text-sm font-bold text-slate-400">No active alerts for {symbol}</div>
          )}
        </div>

        <div className="border-t border-slate-100 pt-6">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">Add New Alert</h3>
          <div className="flex gap-2">
            <input 
              type="number" 
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              placeholder={`Price`}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:border-brand-red"
            />
            <button 
              onClick={() => {
                if(newPrice) {
                  setAlerts([...alerts, { id: Math.random().toString(), price: Number(newPrice), condition: Number(newPrice) > currentPrice ? 'Above' : 'Below' }]);
                  setNewPrice('');
                }
              }}
              className="bg-brand-red text-white p-2 rounded-lg hover:bg-red-700 transition cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

interface PreTradeRiskAlertData {
  isOpen: boolean;
  type: 'EXCEEDS_LIMITS' | 'HIGH_UTILIZATION_WARNING';
  accountType: 'live' | 'demo';
  activeBalance: number;
  availableMargin: number;
  requiredMargin: number;
  shortfall: number;
  maxSafeLot: number;
  symbol: string;
  tradeType: 'BUY' | 'SELL';
  lotSize: number;
  leverage: number;
  notional: number;
  executionPrice: number;
}

const PreTradeRiskAlertModal = ({
  data,
  onClose,
  onApplyMaxLot,
  onConfirmTrade,
  onSwitchAccount,
  onQuickDeposit
}: {
  data: PreTradeRiskAlertData | null;
  onClose: () => void;
  onApplyMaxLot: (lot: number) => void;
  onConfirmTrade: () => void;
  onSwitchAccount: () => void;
  onQuickDeposit: () => void;
}) => {
  if (!data || !data.isOpen) return null;

  const isExceeds = data.type === 'EXCEEDS_LIMITS';

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 10 }}
        className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
      >
        {/* Banner Header */}
        <div className={`p-5 flex items-center gap-3 text-white ${
          isExceeds ? 'bg-gradient-to-r from-red-600 via-[#E3000F] to-rose-700' : 'bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700'
        }`}>
          <div className="p-2.5 bg-white/20 rounded-xl shrink-0">
            {isExceeds ? <ShieldAlert className="w-7 h-7 text-white animate-bounce" /> : <AlertTriangle className="w-7 h-7 text-white" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono tracking-widest uppercase bg-black/30 text-white px-2 py-0.5 rounded font-black">
                {isExceeds ? 'PRE-TRADE RISK CHECK BLOCKED' : 'PRE-TRADE MARGIN WARNING'}
              </span>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                data.accountType === 'live' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-amber-300'
              }`}>
                {data.accountType === 'live' ? 'LIVE ECN' : 'DEMO PRACTICE'}
              </span>
            </div>
            <h3 className="text-lg font-extrabold leading-tight mt-1">
              {isExceeds ? 'Order Exceeds Available Margin Limits' : 'High Margin Utilization Advisory'}
            </h3>
          </div>
          <button onClick={onClose} className="ml-auto text-white/80 hover:text-white p-1 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {/* Order Details Card */}
          <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
              <span className="text-xs font-bold text-slate-500 uppercase">Trade Request</span>
              <span className={`text-xs font-black uppercase px-2.5 py-0.5 rounded ${
                data.tradeType === 'BUY' ? 'bg-slate-900 text-emerald-400' : 'bg-brand-red text-white'
              }`}>
                {data.tradeType} {data.lotSize} Lots {data.symbol}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400 block font-mono text-[10px] uppercase">Execution Price</span>
                <span className="font-bold text-slate-900 dark:text-white font-mono">{data.executionPrice.toFixed(5)}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-mono text-[10px] uppercase">Leverage Applied</span>
                <span className="font-bold text-slate-900 dark:text-white font-mono">{data.leverage}x</span>
              </div>
              <div>
                <span className="text-slate-400 block font-mono text-[10px] uppercase">Required Margin</span>
                <span className="font-black text-[#E3000F] font-mono">${data.requiredMargin.toFixed(2)}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-mono text-[10px] uppercase">Available Free Margin</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 font-mono">${data.availableMargin.toFixed(2)}</span>
              </div>
            </div>

            {/* Shortfall / Deficit Alert Bar */}
            {isExceeds && (
              <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 rounded-lg text-xs flex items-center justify-between text-red-700 dark:text-red-300 font-bold">
                <span className="flex items-center gap-1.5">
                  <AlertOctagon className="w-4 h-4 text-red-600 shrink-0" />
                  Margin Shortfall Deficit:
                </span>
                <span className="text-sm font-black font-mono text-red-600 dark:text-red-400">
                  -${data.shortfall.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          {/* Explanation Text */}
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isExceeds ? (
              <>
                Axi Risk Engine intercepted this order. The calculated required margin (<strong>${data.requiredMargin.toFixed(2)}</strong>) exceeds your current available free balance (<strong>${data.availableMargin.toFixed(2)}</strong>) on your <strong>{data.accountType.toUpperCase()}</strong> account.
              </>
            ) : (
              <>
                Executing this order will utilize <strong>{((data.requiredMargin / Math.max(1, data.availableMargin)) * 100).toFixed(1)}%</strong> of your remaining free margin. Operating with high margin utilization increases susceptibility to automatic stop-out if price fluctuates.
              </>
            )}
          </p>

          {/* Real-time Resolution Controls */}
          <div className="space-y-2 pt-1">
            {isExceeds ? (
              <div className="flex flex-col gap-2.5">
                {data.maxSafeLot >= 0.01 && (
                  <button
                    onClick={() => onApplyMaxLot(data.maxSafeLot)}
                    className="w-full bg-[#FFD250] hover:bg-[#FFC518] text-slate-950 font-black py-3 px-4 rounded-xl transition shadow-md cursor-pointer flex items-center justify-center gap-2 text-xs uppercase tracking-wider"
                  >
                    <Zap className="w-4 h-4 text-slate-950" />
                    Auto-Set Safe Volume to {data.maxSafeLot} Lots
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    onClick={onQuickDeposit}
                    className="bg-[#E3000F] hover:bg-red-700 text-white font-bold py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-2 text-xs"
                  >
                    <CreditCard className="w-4 h-4" /> Deposit Funds
                  </button>

                  <button
                    onClick={onSwitchAccount}
                    className="border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-2 text-xs"
                  >
                    <RefreshCw className="w-4 h-4" /> Switch to {data.accountType === 'live' ? 'Demo' : 'Live'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={onConfirmTrade}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black py-3 px-4 rounded-xl transition shadow-md cursor-pointer text-xs uppercase tracking-wider"
                >
                  Confirm & Execute Trade
                </button>
                <button
                  onClick={onClose}
                  className="border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold py-3 px-4 rounded-xl transition cursor-pointer text-xs uppercase tracking-wider"
                >
                  Adjust Parameters
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};

/* Send Modal Component */
const SendModal = ({
  isOpen,
  onClose,
  showToast,
  liveBalance
}: {
  isOpen: boolean;
  onClose: () => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  liveBalance: number;
}) => {
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [asset, setAsset] = useState('USD');

  if (!isOpen) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) {
      if (showToast) showToast('Please enter a valid transfer amount.', 'error');
      return;
    }
    if (!recipient.trim()) {
      if (showToast) showToast('Please enter a recipient address or Account ID.', 'error');
      return;
    }

    if (showToast) {
      showToast('Transfers are not connected to a payment rail yet — no funds were moved.', 'error');
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-blue-500/10 text-blue-600 rounded-xl">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-900 dark:text-white">Send & Transfer Funds</h3>
              <p className="text-xs text-slate-400">Transfer crypto or fiat to external wallet or ID</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSend} className="space-y-4">
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Select Asset</label>
            <select
              value={asset}
              onChange={(e) => setAsset(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-brand-red cursor-pointer"
            >
              <option value="USD">USD - Live Account (${liveBalance.toFixed(2)})</option>
              <option value="BTC">BTC - Bitcoin Wallet</option>
              <option value="ETH">ETH - Ethereum Wallet</option>
              <option value="USDT">USDT - Tether (TRC20 / ERC20)</option>
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Recipient Address / Account ID</label>
            <input
              type="text"
              placeholder="e.g. 0x71C... or AXI-ACCOUNT-99812"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-brand-red"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase block mb-1">Transfer Amount</label>
            <div className="relative">
              <input
                type="number"
                step="any"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 pr-16 text-sm font-black font-mono text-slate-900 dark:text-white focus:outline-none focus:border-brand-red"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                {asset}
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-extrabold py-3.5 rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
          >
            <Send className="w-4 h-4" /> Confirm Send Request
          </button>
        </form>
      </motion.div>
    </div>
  );
};

/* Swap Modal Component */
interface SwapResult { ok: boolean; message: string }

const SwapModal = ({
  isOpen,
  onClose,
  quotes,
  showToast,
  wallet = {},
  cashBalance = 0,
  currencySymbol = '$',
  onSwap
}: {
  isOpen: boolean;
  onClose: () => void;
  quotes: Record<string, MarketQuote>;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  wallet?: Record<string, number>;
  cashBalance?: number;
  currencySymbol?: string;
  onSwap?: (from: string, to: string, amount: number) => SwapResult;
}) => {
  const [fromSymbol, setFromSymbol] = useState('USD');
  const [toSymbol, setToSymbol] = useState('BTC');
  const [amount, setAmount] = useState('');

  if (!isOpen) return null;

  const btcPrice = quotes['BTCUSD']?.price || 0;
  const ethPrice = quotes['ETHUSD']?.price || 0;

  const priceOf = (sym: string): number => {
    if (sym === 'USD') return 1;
    if (sym === 'BTC') return btcPrice;
    if (sym === 'ETH') return ethPrice;
    return 0;
  };

  const rate = priceOf(fromSymbol) > 0 && priceOf(toSymbol) > 0 ? priceOf(toSymbol) / priceOf(fromSymbol) : 0;
  const outputVal = (parseFloat(amount) || 0) * rate;
  const available = fromSymbol === 'USD' ? Math.max(0, cashBalance) : Number(wallet[fromSymbol] || 0);
  const insufficient = (parseFloat(amount) || 0) > available + 1e-9;
  const sameAsset = fromSymbol === toSymbol;

  const switchAssets = () => {
    setFromSymbol(toSymbol);
    setToSymbol(fromSymbol);
    setAmount('');
  };

  const applyMax = () => setAmount(fromSymbol === 'USD' ? available.toFixed(2) : String(available));

  const handleExecuteSwap = () => {
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) {
      if (showToast) showToast('Please enter a valid amount to swap.', 'error');
      return;
    }
    if (sameAsset) {
      if (showToast) showToast('Choose two different assets to swap.', 'error');
      return;
    }
    if (insufficient) {
      if (showToast) showToast(`Insufficient ${fromSymbol} balance — you have ${fromSymbol === 'USD' ? `${currencySymbol}${available.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${available} ${fromSymbol}`}.`, 'error');
      return;
    }

    if (onSwap) {
      const result = onSwap(fromSymbol, toSymbol, num);
      if (!result.ok) {
        if (showToast) showToast(result.message, 'error');
        return;
      }
      if (showToast) showToast(result.message, 'success');
      setAmount('');
      onClose();
      return;
    }

    if (showToast) {
      showToast(`🔄 Instant Swap Complete! Swapped ${num} ${fromSymbol} for ${outputVal.toFixed(6)} ${toSymbol} at 0% fee!`, 'success');
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-purple-500/10 text-purple-600 rounded-xl">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base text-slate-900 dark:text-white">Instant 0% Fee Swap</h3>
              <p className="text-xs text-slate-400">Convert crypto & currencies instantly with zero slippage</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Pay With */}
          <div className="bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
              <span>You Pay</span>
              <span>Rate: 1 {fromSymbol} ≈ {rate > 0 ? rate.toFixed(4) : '—'} {toSymbol}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={fromSymbol === 'USD' ? '0.00' : '0.00000000'}
                className="w-full bg-transparent text-lg font-black font-mono text-slate-900 dark:text-white focus:outline-none"
              />
              <select
                value={fromSymbol}
                onChange={(e) => { setFromSymbol(e.target.value); setAmount(''); }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold px-3 py-2 rounded-lg cursor-pointer text-slate-900 dark:text-white"
              >
                <option value="BTC">BTC</option>
                <option value="ETH">ETH</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-500">
              <span>
                Balance: <strong className="text-slate-700 dark:text-slate-200 font-mono">
                  {fromSymbol === 'USD'
                    ? `${currencySymbol}${available.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : `${available} ${fromSymbol}`}
                </strong>
              </span>
              <button
                type="button"
                onClick={applyMax}
                disabled={available <= 0}
                className="px-2 py-0.5 rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-[10px] font-black uppercase tracking-wide hover:opacity-80 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Max
              </button>
            </div>
          </div>

          {/* Swap direction button */}
          <div className="flex justify-center -my-2 relative z-10">
            <button
              type="button"
              onClick={switchAssets}
              className="p-2 bg-purple-600 text-white rounded-full shadow-md hover:bg-purple-500 transition cursor-pointer"
              aria-label="Swap direction"
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          {/* Receive */}
          <div className="bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <div className="text-xs text-slate-400 mb-1">You Receive (Estimated)</div>
            <div className="flex items-center gap-2">
              <div className="w-full text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                {amount && !isNaN(parseFloat(amount)) ? outputVal.toLocaleString(undefined, { maximumFractionDigits: toSymbol === 'USD' ? 2 : 8 }) : '0'}
              </div>
              <select
                value={toSymbol}
                onChange={(e) => { setToSymbol(e.target.value); setAmount(''); }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold px-3 py-2 rounded-lg cursor-pointer text-slate-900 dark:text-white"
              >
                <option value="BTC">BTC</option>
                <option value="ETH">ETH</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          {/* My assets */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 px-3.5 py-2.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">My Assets</div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 py-1.5">
                <div className="text-xs font-black text-slate-800 dark:text-white">${cashBalance.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
                <div className="text-[9px] text-slate-400 font-bold">USD Cash</div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 py-1.5">
                <div className="text-xs font-black text-slate-800 dark:text-white">{Number(wallet.BTC || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })}</div>
                <div className="text-[9px] text-slate-400 font-bold">BTC</div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 py-1.5">
                <div className="text-xs font-black text-slate-800 dark:text-white">{Number(wallet.ETH || 0).toLocaleString(undefined, { maximumFractionDigits: 8 })}</div>
                <div className="text-[9px] text-slate-400 font-bold">ETH</div>
              </div>
            </div>
          </div>

          {insufficient && !sameAsset && amount && (
            <p className="text-[11px] text-red-500 font-semibold">
              Amount exceeds your available {fromSymbol} balance.
            </p>
          )}

          <button
            onClick={handleExecuteSwap}
            disabled={sameAsset || !amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0 || insufficient}
            className="w-full bg-purple-600 hover:bg-purple-500 text-white font-extrabold py-3.5 rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Repeat className="w-4 h-4" /> Swap Now
          </button>
        </div>
      </motion.div>
    </div>
  );
};

/* Deposit Prompt Modal Component */
const LiveDepositPromptModal = ({
  isOpen,
  onClose,
  onGoToDeposit
}: {
  isOpen: boolean;
  onClose: () => void;
  onGoToDeposit: () => void;
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 10 }}
        className="bg-white dark:bg-slate-900 w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 text-center"
      >
        <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto border border-red-500/20">
          <CreditCard className="w-8 h-8" />
        </div>

        <div>
          <div className="bg-red-950/80 text-red-400 text-[10px] font-mono font-extrabold px-2.5 py-0.5 rounded-full inline-block uppercase tracking-wider mb-2 border border-red-800/80">
            LIVE ACCOUNT BALANCE IS $0.00
          </div>
          <h3 className="text-xl font-black text-slate-900 dark:text-white">Fund Your Live Trading Account</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            Your live trading balance is currently <strong>$0.00</strong>. Deposit funds using Visa, Mastercard, Bank Transfer, or Crypto to execute real-market positions on ECN servers.
          </p>
        </div>

        <div className="space-y-2.5 pt-2">
          <button
            onClick={onGoToDeposit}
            className="w-full bg-[#E3000F] hover:bg-red-700 text-white font-black py-3.5 px-4 rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
          >
            <CreditCard className="w-4 h-4" /> Deposit Live Funds Now
          </button>

          <button
            onClick={onClose}
            className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold cursor-pointer"
          >
            Cancel & Return to Market View
          </button>
        </div>
      </motion.div>
    </div>
  );
};

interface MarketsViewProps {
  user?: { id: string; email: string; displayName: string } | null;
  quotes: Record<string, MarketQuote>;
  setQuotes: React.Dispatch<React.SetStateAction<Record<string, MarketQuote>>>;
  openPositions: TradeOrder[];
  setOpenPositions: React.Dispatch<React.SetStateAction<TradeOrder[]>>;
  addOpenPosition?: (pos: TradeOrder) => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  balance: number;
  setBalance: React.Dispatch<React.SetStateAction<number>>;
  liveBalance: number;
  setLiveBalance: React.Dispatch<React.SetStateAction<number>>;
  closedPositions: ClosedPosition[];
  setClosedPositions: React.Dispatch<React.SetStateAction<ClosedPosition[]>>;
  priceAlerts: PriceAlert[];
  setPriceAlerts: React.Dispatch<React.SetStateAction<PriceAlert[]>>;
  setView: (view: ViewType) => void;
}

export default function MarketsView({
  user = null,
  quotes,
  setQuotes,
  openPositions,
  setOpenPositions,
  addOpenPosition,
  showToast,
  balance,
  setBalance,
  liveBalance,
  setLiveBalance,
  setView
}: MarketsViewProps) {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSD');
  const [marketFilter, setMarketFilter] = useState<'All' | 'Top Gainers' | 'Top Losers' | 'FX' | 'Crypto' | 'Commodities' | 'Indices' | 'Shares'>('All');
  const [showSessionsTracker, setShowSessionsTracker] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 0);
    return () => clearTimeout(timer);
  }, []);
  
  // Order entry state & Account Type toggle (Defaults to 'live')
  const [accountType, setAccountType] = useState<'live' | 'demo'>('live');
  const [riskAlertData, setRiskAlertData] = useState<PreTradeRiskAlertData | null>(null);
  const [chartInterval, setChartInterval] = useState<'60' | '240' | 'D' | 'W'>('60');
  const [lotSize, setLotSize] = useState<number>(0.1);
  const [leverage, setLeverage] = useState<number>(100);
  const [stopLoss, setStopLoss] = useState<string>('');
  const [takeProfit, setTakeProfit] = useState<string>('');
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [pulsingRow, setPulsingRow] = useState<string | null>(null);
  const [tradeSuccess, setTradeSuccess] = useState<'BUY' | 'SELL' | null>(null);
  const [isSessionMenuOpen, setIsSessionMenuOpen] = useState(false);

  // New action modal states
  const [isSendModalOpen, setIsSendModalOpen] = useState(false);
  const [isSwapModalOpen, setIsSwapModalOpen] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState<any>(null);

  // Crypto spot wallet (local, demo) used by the Instant Swap feature.
  const [cryptoWallet, setCryptoWallet] = useState<Record<string, number>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('axi_crypto_wallet') || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem('axi_crypto_wallet', JSON.stringify(cryptoWallet)); } catch { /* ignore */ }
  }, [cryptoWallet]);

  useEffect(() => {
    const unsubscribe = subscribePaymentConfig((centralConfig) => {
      if (centralConfig.maintenanceMode) {
        setMaintenanceMode(centralConfig.maintenanceMode);
      }
    });
    return () => unsubscribe();
  }, []);

  const currentQuote = quotes[selectedSymbol] || quotes['BTCUSD'];
  const activeBalance = accountType === 'live' ? liveBalance : balance;

  // Real-time market position P&L tracking based on strictly real quotes
  useEffect(() => {
    if (!openPositions || openPositions.length === 0) return;
    setOpenPositions(prev =>
      prev.map(pos => {
        const liveQuote = quotes[pos.symbol];
        if (!liveQuote || !liveQuote.price) return pos;
        
        // Calculate exact real P&L based on contract specifications
        const priceDiff = pos.type === 'BUY' 
          ? (liveQuote.price - pos.openPrice) 
          : (pos.openPrice - liveQuote.price);
        
        const contractMultiplier = pos.symbol.includes('BTC') ? 1 : pos.symbol.includes('XAU') ? 100 : pos.symbol.includes('US30') || pos.symbol.includes('SPX') ? 1 : 100000;
        const realProfit = priceDiff * pos.volume * contractMultiplier;
        
        return {
          ...pos,
          currentPrice: liveQuote.price,
          profit: Number(realProfit.toFixed(2))
        };
      })
    );
  }, [quotes, openPositions.length, setOpenPositions]);
  
  // Update SL/TP defaults when symbol changes
  useEffect(() => {
    if (currentQuote) {
      const isJPY = currentQuote.symbol.includes('JPY');
      const offset = isJPY ? 1.0 : (currentQuote.price > 1000 ? 50 : 0.0050);
      setStopLoss((currentQuote.price - offset).toFixed(isJPY ? 2 : 5));
      setTakeProfit((currentQuote.price + offset).toFixed(isJPY ? 2 : 5));
    }
  }, [selectedSymbol]);

  // Calculate P&L
  const openPnL = openPositions.reduce((acc, pos) => acc + pos.profit, 0);
  const openPnLPercent = activeBalance > 0 ? (openPnL / activeBalance) * 100 : 0;
  
  // Margin Used
  const marginUsed = openPositions.reduce((acc, pos) => {
    const mult = pos.symbol === 'BTCUSD' ? 1 : (pos.symbol === 'XAUUSD' ? 100 : 100000);
    const notional = pos.entryPrice * pos.volume * mult;
    return acc + (notional / 100);
  }, 0);

  // Functional Instant Swap: converts USD cash <-> BTC/ETH spot in the local wallet.
  const performSwap = (from: string, to: string, amt: number): { ok: boolean; message: string } => {
    // Live balance swaps are never simulated — no exchange rail is connected.
    if (accountType === 'live') return { ok: false, message: 'Live balance swaps are not connected yet — switch to Demo to practice.' };
    const validFrom = ['USD', 'BTC', 'ETH'].includes(from);
    const validTo = ['USD', 'BTC', 'ETH'].includes(to);
    if (!validFrom || !validTo || from === to) return { ok: false, message: 'Invalid swap pair.' };
    if (!amt || amt <= 0 || !isFinite(amt)) return { ok: false, message: 'Enter a valid amount to swap.' };

    const btcPrice = quotes['BTCUSD']?.price || 0;
    const ethPrice = quotes['ETHUSD']?.price || 0;
    const priceOf = (s: string) => (s === 'USD' ? 1 : s === 'BTC' ? btcPrice : s === 'ETH' ? ethPrice : 0);
    const rate = priceOf(to) / priceOf(from);
    if (!isFinite(rate) || rate <= 0) return { ok: false, message: 'Live rates are unavailable right now — try again shortly.' };
    const output = amt * rate;

    // Swaps only touch the demo cash balance — live is declined above.
    const cashNow = balance;
    const adjustCash = (delta: number) => {
      setBalance((prev) => Math.max(0, Number(prev || 0) + delta));
    };

    if (from === 'USD') {
      if (amt > cashNow + 1e-9) return { ok: false, message: 'Insufficient cash balance for this swap.' };
      adjustCash(-amt);
    } else {
      const have = Number(cryptoWallet[from] || 0);
      if (amt > have + 1e-9) return { ok: false, message: `Insufficient ${from} balance for this swap.` };
    }

    if (to === 'USD') adjustCash(output);
    setCryptoWallet((prev) => {
      const next = { ...prev };
      if (from !== 'USD') next[from] = Number((Number(next[from] || 0) - amt).toFixed(8));
      if (to !== 'USD') next[to] = Number((Number(next[to] || 0) + output).toFixed(8));
      return next;
    });

    const fromLabel = from === 'USD' ? `$${amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${amt} ${from}`;
    const toLabel = to === 'USD' ? `$${output.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${output.toLocaleString(undefined, { maximumFractionDigits: 8 })} ${to}`;
    return { ok: true, message: `🔄 Swapped ${fromLabel} → ${toLabel} at 0% fee (Demo balance updated).` };
  };

  // Order entry: Market / Limit / Stop — all selectable. Limit and Stop orders are
  // parked as working orders and fill automatically when price touches the level.
  const [entryType, setEntryType] = useState<'Market' | 'Limit' | 'Stop'>('Market');
  const [entryPrice, setEntryPrice] = useState<string>('');
  const [pendingOrders, setPendingOrders] = useState<Array<{
    id: string; symbol: string; side: 'BUY' | 'SELL'; type: 'Limit' | 'Stop';
    price: number; lotSize: number; leverage: number;
  }>>([]);

  const selectEntryType = (tab: 'Market' | 'Limit' | 'Stop') => {
    setEntryType(tab);
    if (tab !== 'Market' && currentQuote) setEntryPrice(String(currentQuote.price));
  };

  const cancelPending = (id: string) => {
    setPendingOrders(prev => prev.filter(o => o.id !== id));
    showToast('Pending order cancelled', 'info');
  };

  // Fill working orders when the market touches their level.
  useEffect(() => {
    if (!pendingOrders.length || !currentQuote) return;
    const filled = pendingOrders.filter(o =>
      o.symbol === currentQuote.symbol && (
        (o.type === 'Limit' && ((o.side === 'BUY' && currentQuote.price <= o.price) || (o.side === 'SELL' && currentQuote.price >= o.price))) ||
        (o.type === 'Stop' && ((o.side === 'BUY' && currentQuote.price >= o.price) || (o.side === 'SELL' && currentQuote.price <= o.price)))
      )
    );
    if (!filled.length) return;
    setPendingOrders(prev => prev.filter(o => !filled.includes(o)));
    filled.forEach(o => {
      addOpenPosition({
        id: `ORD-FILL-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        symbol: o.symbol,
        type: o.side,
        entryPrice: o.price,
        currentPrice: o.price,
        volume: o.lotSize,
        profit: 0,
        timestamp: new Date().toISOString(),
      });
      showToast(`${o.type} ${o.side === 'BUY' ? 'buy' : 'sell'} order filled at ${o.price}`, 'success');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrders, currentQuote]);

  // Pre-Trade Check & Trade Execution Handler
  const handleTrade = (type: 'BUY' | 'SELL', forceBypassWarning: boolean = false) => {
    // AUTH: trading requires an authenticated session. Guests are sent to login —
    // no orders, no fake fills, no balance movement for logged-out visitors.
    if (!user) {
      if (showToast) showToast('Log in to place orders — trading requires an account.', 'error');
      setView('login');
      return;
    }
    if (!currentQuote) return;
    // Live trading is never simulated: no broker execution gateway is connected,
    // so live orders are declined honestly instead of being fake-filled locally.
    if (accountType === 'live') {
      if (showToast) showToast('Live execution is not connected yet. Switch to Demo to place practice orders.', 'error');
      return;
    }
    // Limit / Stop entries are parked as working orders instead of filling at market.
    if (entryType !== 'Market') {
      const px = parseFloat(entryPrice) || currentQuote.price;
      if (!(px > 0)) {
        if (showToast) showToast('Enter a valid entry price for this order type.', 'error');
        return;
      }
      setPendingOrders(prev => [{
        id: `PND-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
        symbol: currentQuote.symbol, side: type, type: entryType,
        price: px, lotSize, leverage,
      }, ...prev]);
      if (showToast) showToast(`${entryType} ${type === 'BUY' ? 'buy' : 'sell'} order placed at ${px} — working until price touches it.`, 'success');
      return;
    }

    // Check Maintenance Mode
    if (maintenanceMode?.active && maintenanceMode?.disableTrading !== false) {
      if (showToast) {
        showToast(`⚠️ ${maintenanceMode.message || 'Market order execution is temporarily paused for scheduled maintenance.'}`, 'error');
      }
      return;
    }

    const isBuy = type === 'BUY';
    const executionPrice = isBuy ? currentQuote.price + currentQuote.askDiff : currentQuote.price + currentQuote.bidDiff;
    
    const mult = currentQuote.symbol === 'BTCUSD' ? 1 : (currentQuote.symbol === 'XAUUSD' ? 100 : 100000);
    const notional = executionPrice * lotSize * mult;
    const requiredMargin = notional / leverage;
    const availableMargin = Math.max(0, activeBalance - marginUsed);

    // Calculate maximum safe lot size based on available free margin
    const rawMaxSafeLot = (availableMargin * leverage) / (executionPrice * mult);
    const maxSafeLot = Math.max(0.01, Math.floor(rawMaxSafeLot * 100) / 100);

    // PRE-TRADE RISK CHECK 1: Exceeds available free margin
    if (requiredMargin > availableMargin) {
      setRiskAlertData({
        isOpen: true,
        type: 'EXCEEDS_LIMITS',
        accountType,
        activeBalance,
        availableMargin,
        requiredMargin,
        shortfall: Math.max(0, requiredMargin - availableMargin),
        maxSafeLot,
        symbol: selectedSymbol,
        tradeType: type,
        lotSize,
        leverage,
        notional,
        executionPrice
      });
      if (showToast) showToast(`🛑 Pre-Trade Risk Check Blocked: Insufficient Margin on ${accountType.toUpperCase()} account`, 'error');
      return;
    }

    // PRE-TRADE RISK CHECK 2: High Margin Utilization (> 75% free margin used)
    if (!forceBypassWarning && requiredMargin > availableMargin * 0.75) {
      setRiskAlertData({
        isOpen: true,
        type: 'HIGH_UTILIZATION_WARNING',
        accountType,
        activeBalance,
        availableMargin,
        requiredMargin,
        shortfall: 0,
        maxSafeLot,
        symbol: selectedSymbol,
        tradeType: type,
        lotSize,
        leverage,
        notional,
        executionPrice
      });
      return;
    }

    // Initial profit based on spread
    const initialProfit = 0 - (currentQuote.spread * lotSize * (currentQuote.symbol.includes('JPY') ? 100 : 10000));

    // Submit order
    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newOrder: TradeOrder = {
      id: orderId,
      symbol: selectedSymbol,
      type,
      entryPrice: executionPrice,
      currentPrice: executionPrice,
      volume: lotSize,
      profit: initialProfit,
      timestamp: new Date().toISOString(),
    };

    if (addOpenPosition) addOpenPosition(newOrder);
    else setOpenPositions(prev => [...prev, newOrder]);
    setRiskAlertData(null);

    // Sync order to backend trading engine (authenticated so the server attributes the
    // order to this trader and may announce it; anonymous demo sync is still accepted)
    authHeaders({ 'Content-Type': 'application/json' })
      .then((headers) => fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...newOrder,
          accountType: accountType,
          executionVenue: accountType === 'demo' ? 'AxiCorp-Demo Server' : 'Not connected'
        })
      }).catch(() => undefined))
      .catch(() => console.info('Order backend sync skipped (not signed in):', accountType));

    if (showToast) {
      if (accountType === 'demo') {
        showToast(`🟢 Practice Order Executed: ${type} ${lotSize} ${selectedSymbol}`, 'success');
      } else {
        showToast(`✓ Live Order Executed: ${type} ${lotSize} ${selectedSymbol} [AxiCorp-Live ECN]`, 'success');
      }
    }
  };

  const filteredMarkets = Object.values(quotes)
    .filter(q => {
      if (marketFilter === 'All') return true;
      if (marketFilter === 'FX') return q.category === 'Forex';
      if (marketFilter === 'Crypto') return q.category === 'Crypto';
      if (marketFilter === 'Commodities') return q.category === 'Commodities';
      if (marketFilter === 'Indices') return q.category === 'Indices';
      if (marketFilter === 'Shares') return q.category === 'Shares';
      if (marketFilter === 'Top Gainers') return q.change > 0;
      if (marketFilter === 'Top Losers') return q.change < 0;
      return true;
    })
    .sort((a, b) => {
      if (marketFilter === 'Top Gainers') return b.change - a.change;
      if (marketFilter === 'Top Losers') return a.change - b.change;
      return 0;
    });

  if (isLoading) {
    return (
      <div className="bg-white min-h-screen p-4 font-sans text-slate-900 w-full max-w-[1400px] mx-auto pb-20">
        <div className="flex justify-between items-center pb-4 border-b border-slate-200 mb-6">
          <motion.div animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-9 w-44 bg-slate-200 rounded-lg" />
          <motion.div animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-9 w-36 bg-slate-200 rounded-lg" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 min-w-0 flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <motion.div animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-20 bg-slate-200 rounded-xl" />
              <motion.div animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-20 bg-slate-200 rounded-xl" />
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <motion.div 
                  key={i}
                  animate={{ opacity: [0.4, 0.8, 0.4] }} 
                  transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.1 }} 
                  className="h-12 bg-slate-200 rounded-lg w-full flex items-center justify-between px-3"
                />
              ))}
            </div>
          </div>

          <div className="lg:col-span-8 min-w-0 flex flex-col gap-4">
            <motion.div animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-[380px] bg-slate-200 rounded-xl w-full" />
            <motion.div animate={{ opacity: [0.4, 0.8, 0.4] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-44 bg-slate-200 rounded-xl w-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="markets-terminal bg-white min-h-screen pb-20 md:pb-10 font-sans text-slate-900 w-full">

      {/* ===== Marketing overview (sheet pattern) — the live terminal stays directly below ===== */}
      <section className="bg-[#0B0D14] text-white border-b border-white/10">
        <div className="home-shell py-12 md:py-16">
          <span className="inline-block text-[#E3000F] bg-[#E3000F]/15 border border-[#E3000F]/30 text-[11px] font-black tracking-[0.18em] uppercase px-3 py-1.5 rounded-full">Live markets</span>
          <h1 className="mt-4 text-3xl md:text-5xl font-medium tracking-tight">Trade Global Markets</h1>
          <p className="mt-4 max-w-2xl text-sm md:text-base text-white/70 leading-7">
            Access forex, indices, commodities, shares and crypto with competitive spreads and fast execution — then place your trade in the same terminal below.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => document.getElementById('terminal-order-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="bg-[#E3000F] hover:bg-red-600 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
            >
              Open trading terminal
            </button>
            <button
              type="button"
              onClick={() => setView?.('tools')}
              className="border border-white/25 hover:border-white/60 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
            >
              Explore trading tools
            </button>
          </div>

          <dl className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { value: '1,000+', label: 'Instruments' },
              { value: '0.0', label: 'Spreads from (pips)' },
              { value: '5', label: 'Asset classes' },
              { value: '24/5', label: 'Support' },
            ].map(stat => (
              <div key={stat.label} className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <dt className="text-[10px] font-black uppercase tracking-widest text-white/50">{stat.label}</dt>
                <dd className="mt-1 text-xl md:text-2xl font-black text-white">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Asset-class cards — jump straight into the matching terminal filter */}
      <section className="bg-[#0B0D14] text-white">
        <div className="home-shell pb-12 md:pb-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-lg md:text-xl font-black uppercase tracking-wide">Explore asset classes</h2>
            <span className="text-[11px] font-semibold text-white/50">Counts reflect instruments available in this terminal</span>
          </div>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {OVERVIEW_CATEGORIES.map(cat => {
              const CatIcon = cat.icon;
              const count = Object.values(quotes).filter(q => {
                if (cat.key === 'FX') return q.category === 'Forex';
                return q.category === cat.key;
              }).length;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => { setMarketFilter(cat.key); document.getElementById('terminal-order-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                  className="group rounded-2xl bg-white/5 border border-white/10 p-5 text-left hover:border-[#E3000F]/60 hover:bg-white/[0.07] transition cursor-pointer"
                >
                  <span className="inline-grid h-10 w-10 place-items-center rounded-xl bg-[#E3000F]/15 text-[#E3000F] group-hover:bg-[#E3000F] group-hover:text-white transition">
                    <CatIcon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-3 text-sm font-black uppercase tracking-wide">{cat.label}</p>
                  <p className="mt-1 text-xs text-white/55 leading-5">{cat.note}</p>
                  <p className="mt-2 text-[11px] font-black text-[#E3000F]">{count} instruments</p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Live instrument strip — same feed as the terminal below */}
      <section className="home-shell py-10 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg md:text-xl font-black uppercase tracking-wide text-slate-950">Live prices</h2>
            <p className="mt-1 text-xs text-slate-500">Indicative prices from the same feed as the trading terminal. Execution is always confirmed in the ticket.</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {OVERVIEW_SYMBOLS.map(sym => {
            const q = quotes[sym];
            if (!q) return null;
            const up = q.change >= 0;
            return (
              <div key={sym} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-900">{q.name}</p>
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mt-0.5">{q.symbol}</p>
                  </div>
                  <HistorySpark history={q.history} positive={up} />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-lg font-black font-mono text-slate-950">{q.price.toLocaleString(undefined, { maximumFractionDigits: q.price > 100 ? 2 : 5 })}</p>
                    <p className={`text-xs font-black font-mono ${up ? 'text-[#12B76A]' : 'text-[#E3000F]'}`}>{up ? '+' : ''}{q.change.toFixed(2)}% <span className="text-slate-400 font-semibold">· spread {q.spread}</span></p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedSymbol(q.symbol); document.getElementById('terminal-order-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                    className="bg-slate-950 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-[11px] font-black uppercase tracking-wider transition cursor-pointer"
                  >
                    Trade
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Trading Session Navigation - Mobile & Desktop */}
      <div className="flex flex-col md:flex-row border-b border-neutral-300 px-4 py-3 justify-between items-center bg-[#f4f3ef] sticky top-0 z-20 gap-3">
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
          <div className="relative">
            <button 
              onClick={() => setIsSessionMenuOpen(!isSessionMenuOpen)}
              className="flex items-center gap-2 bg-slate-900 text-white px-3 py-2 rounded-xl text-xs font-black shadow-md cursor-pointer hover:bg-slate-800 transition"
            >
              Menu
              <svg className={`w-3.5 h-3.5 transition-transform ${isSessionMenuOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
            </button>
            
            <AnimatePresence>
              {isSessionMenuOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="absolute top-full left-0 mt-2 w-48 bg-white border border-slate-200 shadow-xl rounded-xl overflow-hidden z-50 flex flex-col"
                >
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('dashboard'); }} className="text-left px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 border-b border-slate-100 cursor-pointer">Dashboard</button>
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('markets'); }} className="text-left px-4 py-3 text-sm font-bold text-brand-red hover:bg-slate-50 border-b border-slate-100 bg-brand-red/5 cursor-pointer">Trade (Markets)</button>
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('funds'); }} className="text-left px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 border-b border-slate-100 cursor-pointer">Funds & Deposit</button>
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('settings'); }} className="text-left px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer">Settings</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Session Mode Indicator & Global Sessions Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSessionsTracker(!showSessionsTracker)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition border cursor-pointer ${
                showSessionsTracker 
                  ? 'bg-slate-900 text-brand-yellow border-slate-700 shadow-sm' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-brand-yellow" />
              Global Sessions
            </button>

            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-black transition bg-red-600 text-white shadow-md">
                <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse"></span>
                Account (${liveBalance.toFixed(2)})
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons Bar: Deposit, Sell, Send, Swap */}
        <div className="terminal-actions flex items-center gap-2 w-full md:w-auto justify-end overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setView('funds')}
            className="flex items-center gap-1.5 bg-[#E3000F] hover:bg-red-700 text-white px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-md transition cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" /> Deposit
          </button>

          <button
            onClick={() => handleTrade('SELL')}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-red-400 px-3 py-2 rounded-xl text-xs font-extrabold border border-red-500/30 transition cursor-pointer whitespace-nowrap"
          >
            <TrendingDown className="w-3.5 h-3.5 text-red-500" /> Quick Sell
          </button>

          <button
            onClick={() => setIsSendModalOpen(true)}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-md transition cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" /> Send
          </button>

          <button
            onClick={() => setIsSwapModalOpen(true)}
            className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-md transition cursor-pointer whitespace-nowrap"
          >
            <Repeat className="w-3.5 h-3.5" /> Swap
          </button>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto p-2 sm:p-4 flex flex-col gap-4">
        
        {/* Global Market Sessions Tracker Bar */}
        <AnimatePresence>
          {showSessionsTracker && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <MarketSessionsTracker />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN: Markets List & Dashboard (mobile full width) */}
        <div className="lg:col-span-4 min-w-0 flex flex-col gap-4">
          {/* Dashboard Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Open P&L</div>
              <div className={`text-xl font-black ${openPnL >= 0 ? 'text-emerald-500' : 'text-brand-red'}`}>
                {openPnL >= 0 ? '+' : ''}{openPnL.toFixed(2)}
              </div>
              <div className={`text-xs font-bold ${openPnL >= 0 ? 'text-emerald-500' : 'text-brand-red'}`}>
                {openPnL >= 0 ? '+' : ''}{openPnLPercent.toFixed(2)}%
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Margin Used</div>
              <div className="text-xl font-black text-slate-900">
                ${marginUsed.toFixed(2)}
              </div>
              <div className="text-xs font-bold text-slate-500">
                {liveBalance > 0 ? ((marginUsed/liveBalance)*100).toFixed(2) : '0.00'}%
              </div>
            </div>
          </div>

          {/* Markets List */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col h-[320px] lg:h-[calc(100vh-200px)]">
            <div className="flex flex-col gap-2 px-4 py-3 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Markets ({filteredMarkets.length})</h3>
                <button onClick={() => setIsAlertsOpen(true)} className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer">
                  <Bell className="w-3.5 h-3.5" />
                  Alerts
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar text-[10px] font-bold py-1">
                {(['All', 'FX', 'Crypto', 'Commodities', 'Indices', 'Shares', 'Top Gainers', 'Top Losers'] as const).map(filter => (
                  <button 
                    key={filter} 
                    onClick={() => setMarketFilter(filter)}
                    className={`px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap ${
                      marketFilter === filter 
                        ? filter === 'Top Gainers' ? 'bg-emerald-600 text-white' : filter === 'Top Losers' ? 'bg-rose-600 text-white' : 'bg-brand-red text-white' 
                        : 'text-slate-600 hover:bg-slate-100 bg-slate-50 border border-slate-200'
                    }`}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto">
              {filteredMarkets.map(q => {
                const isSelected = selectedSymbol === q.symbol;
                const isPositive = q.change >= 0;
                const sentiment = getAssetSentiment(q.symbol, q.change);
                return (
                  <motion.div 
                    key={q.symbol}
                    onClick={() => setSelectedSymbol(q.symbol)}
                    animate={pulsingRow === q.symbol ? { backgroundColor: ['#10b981', '#f0fdf4', isSelected ? '#fef2f2' : '#ffffff'] } : {}}
                    transition={{ duration: 0.8 }}
                    className={`flex items-center justify-between p-3 border-b border-slate-50 cursor-pointer transition ${isSelected && pulsingRow !== q.symbol ? 'bg-brand-red/5' : 'hover:bg-slate-50'}`}
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                      <AssetBrandLogo symbol={q.symbol} size="md" />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-sm text-slate-900">{q.symbol.replace(/([A-Z]{3})([A-Z]{3})/, '$1/$2')}</div>
                        <div className="text-xs text-slate-400 truncate">{q.name}</div>
                        
                        {/* Market Sentiment Indicator for each asset */}
                        <div className="mt-1.5 flex items-center gap-1.5 w-full max-w-[140px]">
                          <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden flex">
                            <div className="bg-emerald-500 h-full transition-all duration-500" style={{ width: `${sentiment.longPercent}%` }} />
                            <div className="bg-rose-500 h-full transition-all duration-500" style={{ width: `${sentiment.shortPercent}%` }} />
                          </div>
                          <span className="text-[9px] font-bold font-mono text-slate-500 shrink-0">
                            <span className="text-emerald-600">{sentiment.longPercent}% B</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mx-2 shrink-0 flex items-center justify-center">
                      <MiniQuoteChart price={q.price} change={q.change} symbol={q.symbol} />
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm text-slate-900 font-mono">{q.price.toLocaleString(undefined, { minimumFractionDigits: q.symbol.includes('JPY') ? 2 : (q.price > 1000 ? 2 : 5) })}</div>
                      <div className={`text-xs font-bold ${isPositive ? 'text-emerald-500' : 'text-brand-red'}`}>
                        {isPositive ? '+' : ''}{q.change.toFixed(5)}%
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          
          </div>

          {/* Market Sentiment Gauge for Selected Asset */}
          {currentQuote && (
            <SentimentGauge 
              symbol={selectedSymbol} 
              longPercent={getAssetSentiment(selectedSymbol, currentQuote.change).longPercent} 
            />
          )}
        </div>

        {/* RIGHT COLUMN: Chart & Order Entry */}
        <div className="lg:col-span-8 min-w-0 flex flex-col gap-4">
          
          {/* Chart Section */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <div className="terminal-chart-heading flex flex-wrap items-end justify-between gap-2 mb-4">
              <div>
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h2 className="text-xl font-black text-slate-900">{selectedSymbol.replace(/([A-Z]{3})([A-Z]{3})/, '$1/$2')}</h2>
                  <span className="text-2xl font-black text-slate-900">
                    {currentQuote ? (currentQuote.price > 1000 ? '$' : '') + currentQuote.price.toLocaleString(undefined, { minimumFractionDigits: currentQuote.symbol.includes('JPY') ? 2 : (currentQuote.price > 1000 ? 2 : 5) }) : '...'}
                  </span>
                </div>
                {currentQuote && (
                  <div className={`text-sm font-bold ${currentQuote.change >= 0 ? 'text-emerald-500' : 'text-brand-red'}`}>
                    {currentQuote.change >= 0 ? '+' : ''}{currentQuote.change.toFixed(5)}%
                  </div>
                )}
              </div>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                {([['1H', '60'], ['4H', '240'], ['1D', 'D'], ['1W', 'W']] as const).map(([tf, interval]) => (
                  <button type="button" key={tf} aria-pressed={chartInterval === interval} onClick={() => setChartInterval(interval)} className={`px-2 py-1 text-xs font-bold rounded-md cursor-pointer ${chartInterval === interval ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>
                    {tf}
                  </button>
                ))}
              </div>
              <button onClick={() => setIsAlertsOpen(true)} className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ml-4">
                <Bell className="w-4 h-4" />
                Manage Alerts
              </button>
            </div>

            <div className="w-full">
              <TradingViewWidget symbol={selectedSymbol} theme="light" height={420} interval={chartInterval} />
            </div>
          </div>

          {/* Order Entry */}
          <div id="terminal-order-ticket" className="terminal-ticket bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="terminal-ticket-heading px-4 py-3 border-b border-slate-100 font-bold text-slate-900 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Trading Terminal Order Ticket
              </span>
              <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                Risk Engine Active
              </span>
            </div>

            <div className="flex w-full border-b border-slate-100" role="tablist" aria-label="Order type">
              {(['Market', 'Limit', 'Stop'] as const).map(tab => (
                <button 
                  key={tab}
                  type="button"
                  onClick={() => selectEntryType(tab)}
                  aria-pressed={entryType === tab}
                  className={`flex-1 py-3 text-sm font-bold transition cursor-pointer relative ${entryType === tab ? 'text-brand-red' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  {tab}
                  {entryType === tab && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-red" />}
                </button>
              ))}
            </div>

            <div className="p-4 space-y-4">
              <p className="text-xs text-slate-600">
                {entryType === 'Market'
                  ? 'Market orders only. Instant execution at the best available price.'
                  : entryType === 'Limit'
                  ? 'Limit order — fills when the market reaches your price or better.'
                  : 'Stop order — fills when price breaks through your level.'}
              </p>

              {entryType !== 'Market' && (
                <div>
                  <label htmlFor="entry-price" className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    {entryType === 'Limit' ? 'Limit price' : 'Stop price'}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="entry-price"
                      type="number"
                      step="any"
                      value={entryPrice}
                      onChange={e => setEntryPrice(e.target.value)}
                      className="flex-1 h-10 border border-slate-200 rounded-lg px-3 text-sm font-mono text-slate-900 focus:border-slate-400 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => currentQuote && setEntryPrice(String(currentQuote.price))}
                      className="text-[10px] font-bold text-slate-500 hover:text-slate-700 border border-slate-200 rounded px-2.5 transition-colors"
                    >
                      Use market
                    </button>
                  </div>
                </div>
              )}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center justify-between">
                  <span>Symbol</span>
                </label>
                <div className="flex gap-2">
                  <div className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm font-bold text-slate-900">
                    {selectedSymbol.replace(/([A-Z]{3})([A-Z]{3})/, '$1/$2')}
                  </div>
                  <button 
                    onClick={() => setIsAlertsOpen(true)}
                    className="flex items-center justify-center bg-brand-red text-white rounded-lg px-4 hover:bg-red-700 transition cursor-pointer shadow-sm"
                    title="Manage Price Alerts"
                  >
                    <Bell className="w-4 h-4 mr-1" />
                    <span className="text-xs font-bold uppercase tracking-wider">Alerts</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Lot Size</label>
                <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-1">
                  <button type="button" aria-label="Decrease lot size" onClick={() => setLotSize(prev => Math.max(0.01, Number((prev - 0.01).toFixed(2))))} className="w-10 h-10 flex items-center justify-center bg-white rounded shadow-sm text-slate-600 font-bold cursor-pointer hover:bg-slate-100">-</button>
                  <div className="flex-1 text-center font-black text-slate-900">{lotSize.toFixed(2)}</div>
                  <button type="button" aria-label="Increase lot size" onClick={() => setLotSize(prev => Number((prev + 0.01).toFixed(2)))} className="w-10 h-10 flex items-center justify-center bg-white rounded shadow-sm text-slate-600 font-bold cursor-pointer hover:bg-slate-100">+</button>
                  <div className="pr-3 text-xs font-bold text-slate-400">lots</div>
                </div>
              </div>

              <div>
                <label htmlFor="terminal-stop-loss" className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Stop Loss</label>
                <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3 py-2">
                  <input id="terminal-stop-loss" type="text" inputMode="decimal" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className="w-full outline-none font-bold text-slate-900" />
                  <span className="text-xs font-bold text-slate-400">USD</span>
                </div>
              </div>

              <div>
                <label htmlFor="terminal-take-profit" className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Take Profit</label>
                <div className="flex items-center bg-white border border-slate-200 rounded-lg px-3 py-2">
                  <input id="terminal-take-profit" type="text" inputMode="decimal" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className="w-full outline-none font-bold text-slate-900" />
                  <span className="text-xs font-bold text-slate-400">USD</span>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Leverage</label>
                <div className="flex gap-2">
                  {[1, 5, 10, 100, 500].map(lev => (
                    <button 
                      key={lev}
                      aria-pressed={leverage === lev}
                      onClick={() => setLeverage(lev)}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${leverage === lev ? 'bg-brand-red text-white' : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'}`}
                    >
                      {lev}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Pre-Trade Risk Indicator Bar */}
              {currentQuote && (() => {
                const mult = currentQuote.symbol === 'BTCUSD' ? 1 : (currentQuote.symbol === 'XAUUSD' ? 100 : 100000);
                const reqMargin = (currentQuote.price * lotSize * mult) / leverage;
                const availMargin = Math.max(0, activeBalance - marginUsed);
                const marginRatio = availMargin > 0 ? (reqMargin / availMargin) * 100 : 100;
                const isOverLimit = reqMargin > availMargin || activeBalance <= 0;
                const isHighRisk = marginRatio > 75 && !isOverLimit;

                return (
                  <div className={`p-3 rounded-xl border text-xs font-semibold space-y-2 ${
                    isOverLimit 
                      ? 'bg-red-50 border-red-300 text-red-900' 
                      : (isHighRisk ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-800')
                  }`}>
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="flex items-center gap-1">
                        {isOverLimit ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                        ) : isHighRisk ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        Pre-Trade Risk Status
                      </span>
                      <span className={`font-mono font-black ${isOverLimit ? 'text-red-600' : isHighRisk ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {isOverLimit ? 'LIMIT EXCEEDED 🛑' : isHighRisk ? 'HIGH UTILIZATION ⚠️' : 'PASS ✓'}
                      </span>
                    </div>

                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-300 ${
                          isOverLimit ? 'bg-red-600' : isHighRisk ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, marginRatio)}%` }}
                      />
                    </div>

                    <div className="flex justify-between text-[10px] font-mono text-slate-500 pt-0.5">
                      <span>Req: ${reqMargin.toFixed(2)}</span>
                      <span>Free: ${availMargin.toFixed(2)}</span>
                    </div>
                  </div>
                );
              })()}

              {maintenanceMode?.active && maintenanceMode?.disableTrading !== false && (
                <div className="bg-amber-500/15 border border-amber-500/40 p-3 rounded-xl text-amber-900 dark:text-amber-200 text-xs font-semibold space-y-1">
                  <div className="font-extrabold uppercase text-[10px] text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> Maintenance Mode Active
                  </div>
                  <p className="text-[11px] leading-tight">
                    {maintenanceMode.message || 'Market order execution is temporarily paused for scheduled maintenance.'}
                  </p>
                </div>
              )}

              {pendingOrders.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Working orders ({pendingOrders.length})</p>
                  {pendingOrders.map(o => (
                    <div key={o.id} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800">
                          {o.side === 'BUY' ? 'Buy' : 'Sell'} {o.symbol} · {o.type} @ {o.price}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono">{o.lotSize.toFixed(2)} lots · 1:{o.leverage}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => cancelPending(o.id)}
                        className="text-[10px] font-bold text-red-600 hover:text-red-700 border border-red-200 rounded px-2 py-1 shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <motion.button 
                  whileTap={{ scale: 0.95 }}
                  animate={tradeSuccess === 'BUY' ? { backgroundColor: '#10b981', color: '#ffffff' } : { backgroundColor: '#0f172a', color: '#ffffff' }}
                  onClick={() => handleTrade('BUY')}
                  disabled={maintenanceMode?.active && maintenanceMode?.disableTrading !== false}
                  className="flex-1 font-black py-4 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Buy
                </motion.button>
                <motion.button 
                  whileTap={{ scale: 0.95 }}
                  animate={tradeSuccess === 'SELL' ? { backgroundColor: '#10b981', color: '#ffffff' } : { backgroundColor: '#ffffff', color: '#0f172a' }}
                  onClick={() => handleTrade('SELL')}
                  disabled={maintenanceMode?.active && maintenanceMode?.disableTrading !== false}
                  className="flex-1 border border-slate-200 font-black py-4 rounded-xl transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Sell
                </motion.button>
              </div>

              {currentQuote && (
                <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>Margin Required</span>
                    <strong className="text-slate-900">${((currentQuote.price * lotSize * (currentQuote.symbol === 'BTCUSD' ? 1 : (currentQuote.symbol === 'XAUUSD' ? 100 : 100000))) / leverage).toFixed(2)}</strong>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Spread</span>
                    <strong className="text-slate-900">{currentQuote.spread} pips</strong>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>Commission</span>
                    <strong className="text-slate-900">$0.00</strong>
                  </div>
                  <div className="flex justify-between text-slate-500 pt-2 border-t border-slate-50">
                    <span>Estimated margin</span>
                    <strong className="text-slate-900">${((currentQuote.price * lotSize * (currentQuote.symbol === 'BTCUSD' ? 1 : (currentQuote.symbol === 'XAUUSD' ? 100 : 100000))) / leverage).toFixed(2)}</strong>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>

        </div>
      </div>

      <AnimatePresence>
        <ManageAlertsModal isOpen={isAlertsOpen} onClose={() => setIsAlertsOpen(false)} symbol={selectedSymbol} currentPrice={currentQuote?.price || 0} />
      </AnimatePresence>

      {/* Pre-Trade Risk Check Alert Modal */}
      <AnimatePresence>
        <PreTradeRiskAlertModal
          data={riskAlertData}
          onClose={() => setRiskAlertData(null)}
          onApplyMaxLot={(lot) => {
            setLotSize(lot);
            setRiskAlertData(null);
            if (showToast) showToast(`Volume auto-adjusted to safe limit: ${lot} lots`, 'info');
          }}
          onConfirmTrade={() => {
            if (riskAlertData) handleTrade(riskAlertData.tradeType, true);
          }}
          onSwitchAccount={() => {
            const newMode = accountType === 'live' ? 'demo' : 'live';
            setAccountType(newMode);
            setRiskAlertData(null);
            if (showToast) showToast(`Switched Trading Terminal to ${newMode.toUpperCase()} account`, 'info');
          }}
          onQuickDeposit={() => {
            setRiskAlertData(null);
            if (setView) setView('funds');
          }}
        />
      </AnimatePresence>

      {/* Action Modals */}
      <AnimatePresence>
        <SendModal
          isOpen={isSendModalOpen}
          onClose={() => setIsSendModalOpen(false)}
          showToast={showToast}
          liveBalance={liveBalance}
        />
      </AnimatePresence>

      <AnimatePresence>
        <SwapModal
          isOpen={isSwapModalOpen}
          onClose={() => setIsSwapModalOpen(false)}
          quotes={quotes}
          showToast={showToast}
          cashBalance={accountType === 'live' ? liveBalance : balance}
          currencySymbol="$"
          wallet={cryptoWallet}
          onSwap={performSwap}
        />
      </AnimatePresence>

    </div>
  );
}
