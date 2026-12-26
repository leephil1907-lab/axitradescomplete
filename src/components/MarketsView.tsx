import React, { useState, useEffect } from 'react';
import AssetBrandLogo from './AssetBrandLogo';
import { marketStatus } from '../lib/marketSessions';
import MarketSessionsPanel from './MarketSessionsPanel';
import MarketDataAttribution from './MarketDataAttribution';
import { MarketQuote, TradeOrder, ClosedPosition, PriceAlert, ViewType } from '../types';
import { CANONICAL_INSTRUMENTS } from '../data';
import { subscribePaymentConfig } from '../services/paymentConfigService';
import { authHeaders } from '../utils/authHeaders';
import TradingViewWidget from './TradingViewWidget';
import DepthOfMarket from './DepthOfMarket';
import { motion, AnimatePresence } from 'motion/react';
import { formatPrice, formatChange, changeDirection, formatSpread, quoteStatusLabel, feedState, hasPrice, priceDigits, quoteBook } from '../lib/quoteDisplay';
import { liveMarketFeed } from '../services/liveMarketFeed';
import { contractSizeFor } from '../lib/market';
import { Search, Bell, AlertTriangle, X, Plus, ShieldAlert, ShieldCheck, CheckCircle2, RefreshCw, Zap, ArrowRight, CreditCard, Lock, Info, AlertOctagon, Send, ArrowLeftRight, Repeat, TrendingUp, TrendingDown, DollarSign, Wallet, PlayCircle, Sparkles, Gem, Building2, Cpu, Bot, ArrowLeft, Star, Flame, Coins, ArrowUpDown } from 'lucide-react';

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
      <polyline points={path} fill="none" stroke={positive ? '#12B76A' : '#E4002E'} strokeWidth="2" strokeLinejoin="round" />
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
const POPULAR_SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'XAUUSD', 'XAGUSD', 'US500', 'US30', 'NAS100', 'BTCUSD', 'ETHUSD', 'AAPL', 'TSLA', 'NVDA'];
const MARKET_INSTRUMENT_BY_SYMBOL = new Map(CANONICAL_INSTRUMENTS.map(instrument => [instrument.symbol, instrument]));
const marketDisplaySymbol = (symbol: string) => MARKET_INSTRUMENT_BY_SYMBOL.get(symbol)?.displaySymbol || symbol;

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
          isExceeds ? 'bg-gradient-to-r from-red-600 via-[#E4002E] to-rose-700' : 'bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700'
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
                <span className="font-black text-[#E4002E] font-mono">${data.requiredMargin.toFixed(2)}</span>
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
                    className="bg-[#E4002E] hover:bg-red-700 text-white font-bold py-2.5 px-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-2 text-xs"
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
      showToast('This transfer method is not currently available. No funds were moved.', 'error');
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
            className="w-full bg-[#131316] hover:bg-slate-800 text-white font-extrabold py-3.5 rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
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

    /*
     * There is no swap handler wired to this dialog and no custody service
     * behind it, so nothing has moved. This branch used to report
     * "Instant Swap Complete!" and close — a success message for an operation
     * that never happened. Reporting a fake fill on a live trading account is
     * the worst possible failure mode, so this now refuses and says so.
     */
    if (showToast) {
      showToast('Conversions are currently unavailable for this account. No funds were moved.', 'error');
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
            className="w-full bg-white ring-1 ring-inset ring-[#ECE9E1] hover:bg-[#FAF6EE] text-[#131316] font-extrabold py-3.5 rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
            className="w-full bg-[#E4002E] hover:bg-red-700 text-white font-black py-3.5 px-4 rounded-xl transition shadow-lg flex items-center justify-center gap-2 text-xs uppercase tracking-wider cursor-pointer"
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
  /** Navigate to a generated market page (/markets/<category>[/<symbol>]). */
  navigateMarket?: (path: string) => void;
  /** Symbol selected from the live Assets directory when opening the terminal. */
  initialSymbol?: string;
  /** Open the trading bot pre-configured for a symbol (strategies strip / directory). */
  onOpenBot?: (symbol: string) => void;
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
  setView,
  navigateMarket,
  initialSymbol = 'BTCUSD',
  onOpenBot
}: MarketsViewProps) {
  const [selectedSymbol, setSelectedSymbol] = useState<string>(initialSymbol);
  const [marketFilter, setMarketFilter] = useState<'All' | 'Popular' | 'Top Gainers' | 'Top Losers' | 'FX' | 'Crypto' | 'Perps' | 'Commodities' | 'Indices' | 'Shares'>('All');
  // Axi-style board state: Watchlist / CFDs / 24/7 Perps tabs, header sorting,
  // watchlist stars (shared localStorage key with the assets directory), the
  // ticket side toggle and the collapsed TP/SL fields.
  const [boardTab, setBoardTab] = useState<'watchlist' | 'cfds' | 'perps'>('cfds');
  const [sortKey, setSortKey] = useState<'none' | 'price' | 'change' | 'symbol'>('none');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const toggleSort = (key: 'price' | 'change' | 'symbol') => {
    if (sortKey === key) setSortDir(dir => (dir === 'desc' ? 'asc' : 'desc'));
    else { setSortKey(key); setSortDir('desc'); }
  };
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('axi_market_favorites') || 'null');
      const list = Array.isArray(saved) ? saved.filter((symbol): symbol is string => typeof symbol === 'string') : [];
      return list.length ? list : ['EURUSD', 'BTCUSD', 'US500', 'XAUUSD'];
    } catch { return ['EURUSD', 'BTCUSD', 'US500', 'XAUUSD']; }
  });
  useEffect(() => {
    try { localStorage.setItem('axi_market_favorites', JSON.stringify(favorites)); } catch { /* storage may be disabled */ }
  }, [favorites]);
  const toggleFavorite = (symbol: string) => {
    setFavorites(prev => (prev.includes(symbol) ? prev.filter(s => s !== symbol) : [...prev, symbol]));
  };
  const [ticketSide, setTicketSide] = useState<'BUY' | 'SELL'>('BUY');
  const [showSlTp, setShowSlTp] = useState(false);
  const [marketSearch, setMarketSearch] = useState('');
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
  // Spot settles 1:1 with no margin leverage; leverage trading posts margin
  // against the chosen leverage. The server enforces the same amounts.
  const [tradingMode, setTradingMode] = useState<'spot' | 'leverage'>('leverage');
  const openBotFor = (symbol: string) => {
    if (onOpenBot) onOpenBot(symbol);
    else setView('bot');
  };
  const [stopLoss, setStopLoss] = useState<string>('');
  const [takeProfit, setTakeProfit] = useState<string>('');
  useEffect(() => {
    if (stopLoss || takeProfit) setShowSlTp(true);
  }, [stopLoss, takeProfit]);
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

  const currentQuote = quotes[selectedSymbol];
  const selectedInstrument = MARKET_INSTRUMENT_BY_SYMBOL.get(selectedSymbol);
  const selectedLeverageBadge = selectedInstrument
    ? (selectedInstrument.maxLeverage.startsWith('1:') ? `${selectedInstrument.maxLeverage.slice(2)}:1` : selectedInstrument.maxLeverage)
    : '';
  const selectedStatus = marketStatus(selectedSymbol);
  const selectedBook = quoteBook(currentQuote);
  const historyValues = (currentQuote?.history || []).filter(value => Number.isFinite(value) && value > 0);
  const historyMin = historyValues.length > 1 ? Math.min(...historyValues) : null;
  const historyMax = historyValues.length > 1 ? Math.max(...historyValues) : null;
  const historyPosPct = historyMin !== null && historyMax !== null && currentQuote && historyMax > historyMin
    ? Math.min(100, Math.max(0, ((currentQuote.price - historyMin) / (historyMax - historyMin)) * 100))
    : null;
  const state = feedState(quotes as any, OVERVIEW_SYMBOLS);
  const liveQuoteCount = Object.values(quotes).filter(q => hasPrice(q) && q.status === 'live' && !q.stale).length;
  const hasQuotedPrices = Object.values(quotes).some(q => hasPrice(q));
  const feedStatusLabel = !hasQuotedPrices ? 'Unavailable'
    : state === 'live' ? 'Live'
      : state === 'partial' ? 'Partial'
        : 'Stale';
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
        
        const contractMultiplier = contractSizeFor(pos.symbol);
        const realProfit = priceDiff * pos.volume * contractMultiplier;
        
        return {
          ...pos,
          currentPrice: liveQuote.price,
          profit: Number(realProfit.toFixed(2))
        };
      })
    );
  }, [quotes, openPositions.length, setOpenPositions]);

  // Re-load open positions from the server so a refresh, a new device or a
  // position opened elsewhere all show the same live book. The response is
  // authoritative; nothing is reconstructed from local storage.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/trades', { credentials: 'include', cache: 'no-store' });
        if (!res.ok) return;
        const payload = await res.json().catch(() => ({}));
        if (cancelled || !Array.isArray(payload?.positions)) return;
        const mapped: TradeOrder[] = payload.positions.map((p: any) => ({
          id: p.id,
          symbol: p.symbol,
          type: p.side,
          entryPrice: p.openPrice,
          currentPrice: p.markPrice ?? p.openPrice,
          volume: p.volume,
          profit: p.unrealizedPnl ?? 0,
          timestamp: p.openedAt,
          sl: p.stopLoss ?? undefined,
          tp: p.takeProfit ?? undefined
        }));
        setOpenPositions(mapped);
        if (Array.isArray(payload.pendingOrders)) {
          setPendingOrders(payload.pendingOrders.map((p: any) => ({
            id: p.id,
            symbol: p.symbol,
            side: p.side,
            type: String(p.orderType || 'LIMIT').toUpperCase() === 'STOP' ? 'Stop' as const : 'Limit' as const,
            price: Number(p.openPrice || 0),
            lotSize: Number(p.volume || 0),
            leverage: Number(p.leverage || 100),
          })));
        }
      } catch {
        // A failed refresh leaves whatever the server last confirmed in place.
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, setOpenPositions]);
  
  // SL/TP start empty and are only ever derived from the live quote.
  //
  // They used to be pre-filled on symbol change from the seed quote, which for
  // BTC is 96,450 — so a ticket for BTC at 47,628 showed a stop loss of
  // 96400.00000, i.e. a level almost exactly 2x the market that could never
  // have been reached. Offsets are also quoted in the instrument's own digits
  // so BTC reads 47,578.00 rather than 47578.00000.
  useEffect(() => {
    setStopLoss('');
    setTakeProfit('');
  }, [selectedSymbol]);

  const suggestLevels = () => {
    if (!currentQuote || !hasPrice(currentQuote)) return;
    const digits = priceDigits(currentQuote.symbol, currentQuote.price);
    const isJPY = currentQuote.symbol.includes('JPY');
    const offset = isJPY ? 1.0 : currentQuote.price > 1000 ? currentQuote.price * 0.001 : 0.005;
    setStopLoss((currentQuote.price - offset).toFixed(digits));
    setTakeProfit((currentQuote.price + offset).toFixed(digits));
  };

  // Calculate P&L
  const openPnL = openPositions.reduce((acc, pos) => acc + pos.profit, 0);
  const openPnLPercent = activeBalance > 0 ? (openPnL / activeBalance) * 100 : 0;
  
  // Margin Used
  const marginUsed = openPositions.reduce((acc, pos) => {
    const mult = contractSizeFor(pos.symbol);
    const notional = pos.entryPrice * pos.volume * mult;
    return acc + (notional / 100);
  }, 0);

  // No local wallet conversion or balance mutation is permitted without a connected
  // and authenticated exchange/custody service.
  const performSwap = (_from: string, _to: string, _amt: number): { ok: boolean; message: string } => ({
    ok: false,
    message: 'Conversions are currently unavailable for this account. No funds were moved.',
  });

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

  const cancelPending = async (id: string) => {
    try {
      const response = await fetch(`/api/trades/${encodeURIComponent(id)}/cancel`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) throw new Error(payload?.error || 'The pending order could not be cancelled.');
      setPendingOrders(prev => prev.filter(order => order.id !== id));
      showToast('Pending order cancelled', 'success');
    } catch (error: any) {
      showToast(error?.message || 'The pending order could not be cancelled.', 'error');
    }
  };

  // Pending orders are not stored or filled in the browser. A broker must acknowledge and manage them.

  // Orders are placed against the server. The server re-reads the live quote, checks
  // margin against the stored balance and applies the fill itself, so nothing here
  // decides the price or whether a position exists. The demo toggle is deliberately
  // not wired to this call: only the real account can hold a real position.
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const handleTrade = async (
    type: 'BUY' | 'SELL',
    _forceBypassWarning: boolean = false,
    // Depth-of-Market intents carry their own order type/price/levels; the
    // ticket state stays untouched and the effective values win when set.
    intent?: { orderType?: 'Market' | 'Limit' | 'Stop'; triggerPrice?: number | null; stopLoss?: string; takeProfit?: string },
  ) => {
    if (!user) {
      if (showToast) showToast('Log in to access your trading account.', 'error');
      setView('login');
      return;
    }
    if (accountType === 'demo') {
      if (showToast) showToast('Demo orders are for practice only and are not sent to the market. Switch to a live account to place a real order.', 'info');
      return;
    }
    if (isPlacingOrder) return;
    if (!currentQuote || !Number.isFinite(currentQuote.price) || currentQuote.price <= 0) {
      if (showToast) showToast('No live price is available for this instrument. No order was placed.', 'error');
      return;
    }
    const effectiveType = intent?.orderType ?? entryType;
    const triggerPrice = intent ? (intent.triggerPrice ?? null) : effectiveType === 'Market' ? null : Number(entryPrice);
    if (effectiveType !== 'Market' && (!Number.isFinite(triggerPrice) || Number(triggerPrice) <= 0)) {
      if (showToast) showToast(`Enter a valid ${effectiveType.toLowerCase()} price. No order was placed.`, 'error');
      return;
    }
    const effectiveStopLoss = intent?.stopLoss ?? stopLoss;
    const effectiveTakeProfit = intent?.takeProfit ?? takeProfit;
    setIsPlacingOrder(true);
    try {
      const response = await fetch('/api/trades/open', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: selectedSymbol,
          side: type,
          volume: lotSize,
          leverage,
          // LIMIT parks the order until the market reaches entryPrice; the server
          // decides whether it can fill straight away.
          orderType: effectiveType.toUpperCase(),
          limitPrice: effectiveType === 'Limit' ? triggerPrice : null,
          stopPrice: effectiveType === 'Stop' ? triggerPrice : null,
          stopLoss: effectiveStopLoss === '' ? null : Number(effectiveStopLoss),
          takeProfit: effectiveTakeProfit === '' ? null : Number(effectiveTakeProfit)
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) {
        if (showToast) showToast(String(payload?.error || 'The order was rejected. No position was opened.'), 'error');
        return;
      }
      const position = payload.position;
      const mapped: TradeOrder = {
        id: position.id,
        symbol: position.symbol,
        type: position.side,
        entryPrice: position.openPrice,
        currentPrice: position.openPrice,
        volume: position.volume,
        profit: 0,
        timestamp: position.openedAt,
        sl: position.stopLoss ?? undefined,
        tp: position.takeProfit ?? undefined
      };
      // The server already persisted this position, so push the authoritative
      // row straight into state instead of re-posting through addOpenPosition.
      const isWorking = position.status === 'PENDING';
      if (showToast) showToast(
        String(payload?.message || (isWorking
          ? `${type} ${effectiveType.toLowerCase()} order placed at ${Number(position.openPrice).toFixed(5)}. It fills when the market reaches your price.`
          : `${type} ${lotSize} lots ${selectedSymbol} opened at ${Number(position.openPrice).toFixed(5)}.`)),
        'success'
      );
      if (!isWorking) {
        setOpenPositions(prev => prev.some(p => p.id === mapped.id) ? prev : [mapped, ...prev]);
        setTradeSuccess(type);
        setTimeout(() => setTradeSuccess(null), 1400);
      } else if (effectiveType !== 'Market') {
        setPendingOrders(prev => prev.some(order => order.id === position.id) ? prev : [{
          id: position.id,
          symbol: position.symbol,
          side: position.side,
          type: effectiveType,
          price: Number(position.openPrice),
          lotSize: Number(position.volume),
          leverage: Number(position.leverage),
        }, ...prev]);
      }
    } catch {
      if (showToast) showToast('The order could not be sent. Check your connection and try again.', 'error');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  const filteredMarkets = Object.values(quotes)
    .filter(q => {
      const query = marketSearch.trim().toLowerCase();
      const instrument = MARKET_INSTRUMENT_BY_SYMBOL.get(q.symbol);
      const matchesSearch = !query || [q.symbol, marketDisplaySymbol(q.symbol), q.name, instrument?.exchange || '']
        .some(value => value.toLowerCase().includes(query));
      if (!matchesSearch) return false;
      if (boardTab === 'watchlist' && !favorites.includes(q.symbol)) return false;
      if (boardTab === 'perps' && q.category !== 'Crypto') return false;
      if (marketFilter === 'All') return true;
      if (marketFilter === 'Popular') return POPULAR_SYMBOLS.includes(q.symbol);
      if (marketFilter === 'FX') return q.category === 'Forex';
      if (marketFilter === 'Crypto') return q.category === 'Crypto';
      if (marketFilter === 'Perps') return q.category === 'Crypto';
      if (marketFilter === 'Commodities') return q.category === 'Commodities';
      if (marketFilter === 'Indices') return q.category === 'Indices';
      if (marketFilter === 'Shares') return q.category === 'Shares';
      if (marketFilter === 'Top Gainers') return hasPrice(q) && q.changeAvailable !== false && q.change > 0;
      if (marketFilter === 'Top Losers') return hasPrice(q) && q.changeAvailable !== false && q.change < 0;
      return true;
    })
    .sort((a, b) => {
      if (marketFilter === 'Top Gainers') return b.change - a.change;
      if (marketFilter === 'Top Losers') return a.change - b.change;
      return 0;
    })
    .sort((a, b) => {
      // Board-header sorting. Rows the feed has not priced yet always sort
      // last — a missing price must never outrank a real one.
      if (sortKey === 'none') return 0;
      if (sortKey === 'symbol') {
        return sortDir === 'asc' ? a.symbol.localeCompare(b.symbol) : b.symbol.localeCompare(a.symbol);
      }
      const aPriced = hasPrice(a);
      const bPriced = hasPrice(b);
      if (aPriced !== bPriced) return aPriced ? -1 : 1;
      const aValue = sortKey === 'price' ? a.price : a.change;
      const bValue = sortKey === 'price' ? b.price : b.change;
      return sortDir === 'desc' ? bValue - aValue : aValue - bValue;
    });

  if (isLoading) {
    return (
      <div className="markets-terminal bg-white min-h-screen p-4 text-slate-900 w-full max-w-[1400px] mx-auto pb-20">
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
    <div className="markets-terminal axi-markets-screen term bg-white min-h-screen pb-20 md:pb-10 text-slate-900 w-full">

      {/* ===== Compact terminal header — Axi light style, terminal directly below ===== */}
      <section className="border-b border-[#ECE9E1] bg-[#FAF6EE]">
        <div className="home-shell py-6 md:py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <span className="inline-block rounded-full border border-[#E4002E]/30 bg-white px-3 py-1 text-[11px] font-black uppercase tracking-[0.18em] text-[#B51632] shadow-sm">Live markets</span>
              <h1 className="mt-3 text-2xl font-medium tracking-tight text-[#131316] md:text-4xl">Trade Global Markets</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Explore forex, indices, commodities, shares and crypto markets. Quotes are indicative and freshness-labelled; orders submitted from the terminal are handled by the platform account engine.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => document.getElementById('terminal-order-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="rounded-xl bg-[#E4002E] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#B51632] cursor-pointer"
              >
                Open trading terminal
              </button>
              <button
                type="button"
                onClick={() => setView?.('assets')}
                className="rounded-xl border border-[#ECE9E1] bg-white px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-700 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] cursor-pointer"
              >
                Browse all markets
              </button>
              <button
                type="button"
                onClick={() => setView?.('tools')}
                className="rounded-xl border border-[#ECE9E1] bg-white px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-700 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] cursor-pointer"
              >
                Trading tools
              </button>
            </div>
          </div>

          <dl className="mt-5 flex flex-wrap gap-2">
            {[
              { value: String(CANONICAL_INSTRUMENTS.length), label: 'Listed instruments' },
              { value: String(liveQuoteCount), label: 'Fresh live quotes' },
              { value: String(OVERVIEW_CATEGORIES.length), label: 'Asset classes' },
              { value: state === 'live' ? 'Live' : state === 'partial' ? 'Partial' : state === 'stale' ? 'Stale' : 'Unavailable', label: 'Feed status' },
            ].map(stat => (
              <div key={stat.label} className="inline-flex items-baseline gap-2 rounded-full border border-[#ECE9E1] bg-white px-3.5 py-1.5 shadow-sm">
                <dt className="text-[10px] font-black uppercase tracking-widest text-slate-500">{stat.label}</dt>
                <dd className="text-sm font-black text-[#131316]">{stat.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex items-center gap-2 overflow-x-auto hide-scrollbar pb-1">
            <span className="shrink-0 text-[11px] font-black uppercase tracking-wide text-slate-500">Explore asset classes</span>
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
                  title={cat.note}
                  onClick={() => { setMarketFilter(cat.key); setBoardTab(cat.key === 'Crypto' ? 'perps' : 'cfds'); document.getElementById('markets-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                  className="flex shrink-0 items-center gap-2 rounded-full border border-[#ECE9E1] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] cursor-pointer"
                >
                  <CatIcon className="h-3.5 w-3.5 text-[#E4002E]" aria-hidden="true" />
                  {cat.label}
                  <span className="rounded-full bg-[#E4002E]/10 px-1.5 py-0.5 text-[10px] font-black text-[#B51632]">{count}</span>
                </button>
              );
            })}
            <span className="hidden shrink-0 text-[11px] font-semibold text-slate-400 lg:inline">Counts reflect instruments available in this terminal</span>
          </div>
        </div>
      </section>

      {/* Trading Session Navigation - Mobile & Desktop. On phones the bar is
          NOT sticky and its controls wrap to full-width rows with 40px touch
          targets, instead of being squeezed into one compact sticky strip. */}
      <div className="flex flex-col md:flex-row border-b border-neutral-300 px-3 py-2.5 sm:px-4 sm:py-3 justify-between items-center bg-[#f4f3ef] md:sticky md:top-0 z-20 gap-2.5 md:gap-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto md:flex-nowrap md:justify-start">
          <div className="relative">
            <button 
              onClick={() => setIsSessionMenuOpen(!isSessionMenuOpen)}
              className="flex min-h-10 items-center gap-2 bg-[#131316] text-white px-3.5 py-2.5 rounded-xl text-[13px] font-black shadow-md cursor-pointer hover:bg-slate-800 transition whitespace-nowrap"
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
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('markets'); }} className="text-left px-4 py-3 text-sm font-bold text-brand-red hover:bg-slate-50 border-b border-slate-100 bg-brand-red/5 cursor-pointer">Market directory</button>
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('funds'); }} className="text-left px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 border-b border-slate-100 cursor-pointer">Funds & Deposit</button>
                  <button onClick={() => { setIsSessionMenuOpen(false); setView && setView('settings'); }} className="text-left px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer">Settings</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Session Mode Indicator & Global Sessions Toggle */}
          <div className="flex flex-wrap items-center gap-2 ml-auto md:ml-0">
            <button
              onClick={() => setShowSessionsTracker(!showSessionsTracker)}
              className={`flex min-h-10 items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-[13px] font-black transition border cursor-pointer whitespace-nowrap ${
                showSessionsTracker 
                  ? 'bg-[#131316] text-white border-[#131316] shadow-sm' 
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              Global Sessions
            </button>

            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
              <div className="flex min-h-10 items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-black transition bg-red-600 text-white shadow-md whitespace-nowrap tabular-nums">
                <span className="w-2 h-2 shrink-0 rounded-full bg-red-400 animate-pulse"></span>
                Account (${liveBalance.toFixed(2)})
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons Bar: Deposit, Sell, Send, Swap */}
        <div className="terminal-actions flex max-w-full items-center gap-2 w-full md:w-auto justify-start md:justify-end overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setView('funds')}
            className="flex min-h-10 shrink-0 items-center gap-1.5 bg-[#E4002E] hover:bg-[#B51632] text-white px-4 py-2.5 rounded-xl text-[13px] font-extrabold shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" /> Deposit
          </button>

          <button
            onClick={() => handleTrade('SELL')}
            className="flex min-h-10 shrink-0 items-center gap-1.5 bg-white hover:bg-red-50 text-[#E4002E] px-4 py-2.5 rounded-xl text-[13px] font-extrabold ring-1 ring-inset ring-red-200 transition cursor-pointer whitespace-nowrap"
          >
            <TrendingDown className="w-3.5 h-3.5 text-red-500" /> Quick Sell
          </button>

          <button
            onClick={() => setIsSendModalOpen(true)}
            className="flex min-h-10 shrink-0 items-center gap-1.5 bg-[#131316] hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-[13px] font-extrabold shadow-md transition cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" /> Send
          </button>

          <button
            onClick={() => setIsSwapModalOpen(true)}
            className="flex min-h-10 shrink-0 items-center gap-1.5 bg-white ring-1 ring-inset ring-[#ECE9E1] hover:bg-[#FAF6EE] text-[#131316] px-4 py-2.5 rounded-xl text-[13px] font-extrabold shadow-md transition cursor-pointer whitespace-nowrap"
          >
            <Repeat className="w-3.5 h-3.5" /> Swap
          </button>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto p-3 sm:p-4 flex flex-col gap-4">
        
        {/* Global Market Sessions Tracker Bar */}
        <AnimatePresence>
          {showSessionsTracker && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <MarketSessionsPanel
                quotes={quotes}
                onTrade={(symbol) => setSelectedSymbol(symbol)}
                onBot={openBotFor}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN: Markets List & Dashboard (mobile full width) */}
        <div className="lg:col-span-4 min-w-0 flex flex-col gap-4">
          {/* Dashboard Cards */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#ECE9E1] bg-[#ECE9E1] shadow-sm">
            <div className="bg-white px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Open P&L</div>
              <div className={`text-lg font-black ${openPnL >= 0 ? 'text-emerald-500' : 'text-brand-red'}`}>
                {openPnL >= 0 ? '+' : ''}{openPnL.toFixed(2)}
              </div>
              <div className={`text-xs font-bold ${openPnL >= 0 ? 'text-emerald-500' : 'text-brand-red'}`}>
                {openPnL >= 0 ? '+' : ''}{openPnLPercent.toFixed(2)}%
              </div>
            </div>
            <div className="bg-white px-4 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Margin Used</div>
              <div className="text-lg font-black text-slate-900">
                ${marginUsed.toFixed(2)}
              </div>
              <div className="text-xs font-bold text-slate-500">
                {liveBalance > 0 ? ((marginUsed/liveBalance)*100).toFixed(2) : '0.00'}%
              </div>
            </div>
          </div>

          {/* Markets List */}
          <div id="markets-list" className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden flex flex-col scroll-mt-24">
            <div className="flex flex-col gap-2 px-4 py-3 border-b border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">Markets ({filteredMarkets.length})</h3>
                <div className="flex items-center gap-1.5">
                  <span className="hidden text-[10px] font-bold text-slate-400 sm:inline">{liveQuoteCount} live</span>
                  <button
                    type="button"
                    onClick={() => { void liveMarketFeed.fetchServerQuotes(); }}
                    aria-label="Refresh live prices"
                    title="Refresh live prices now"
                    className="flex items-center justify-center rounded-lg bg-slate-100 p-1.5 text-slate-600 transition hover:bg-slate-200 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={() => setIsAlertsOpen(true)} className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer">
                    <Bell className="w-3.5 h-3.5" />
                    Alerts
                  </button>
                </div>
              </div>

              <label className="relative block">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={marketSearch}
                  onChange={event => setMarketSearch(event.target.value)}
                  placeholder="Search for Instruments"
                  aria-label="Search terminal markets"
                  className="w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-11 pr-10 text-sm font-medium outline-none focus:border-brand-red focus:bg-white"
                />
                {marketSearch && <button type="button" onClick={() => setMarketSearch('')} aria-label="Clear market search" className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"><X className="h-3.5 w-3.5" /></button>}
              </label>

              <div className="flex items-center gap-5 border-b border-slate-100 text-sm" aria-label="Market lists">
                {([['watchlist', 'Watchlist'], ['cfds', 'CFDs'], ['perps', '24/7 Perps']] as const).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    aria-pressed={boardTab === tab}
                    onClick={() => { setBoardTab(tab); if (tab === 'cfds') setMarketFilter('All'); if (tab === 'perps') setMarketFilter('Perps'); }}
                    className={`-mb-px border-b-2 pb-2 font-bold transition cursor-pointer ${boardTab === tab ? 'border-[#131316] text-[#131316]' : 'border-transparent text-slate-400 hover:text-slate-700'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar text-[11px] font-bold py-1">
                {([
                  { value: 'Popular', label: 'Popular CFDs', icon: Flame },
                  { value: 'Crypto', label: 'Crypto', icon: Coins },
                  { value: 'FX', label: 'Forex', icon: DollarSign },
                  { value: 'Indices', label: 'Indices', icon: TrendingUp },
                  { value: 'Commodities', label: 'Commodities', icon: Gem },
                  { value: 'Shares', label: 'Shares', icon: Building2 },
                  { value: 'Top Gainers', label: 'Top Gainers', icon: TrendingUp },
                  { value: 'Top Losers', label: 'Top Losers', icon: TrendingDown },
                ] as const).map(chip => {
                  const ChipIcon = chip.icon;
                  const active = marketFilter === chip.value && boardTab !== 'watchlist';
                  return (
                    <button
                      key={chip.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => { setMarketFilter(chip.value); setBoardTab(chip.value === 'Crypto' ? 'perps' : 'cfds'); }}
                      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 transition cursor-pointer whitespace-nowrap ${active ? 'border-[#131316] bg-white text-[#131316] shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                    >
                      <ChipIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-1 text-[11px] font-bold text-slate-400">
                <button
                  type="button"
                  aria-pressed={sortKey === 'symbol'}
                  onClick={() => toggleSort('symbol')}
                  className="flex items-center gap-1 uppercase tracking-wider transition hover:text-slate-700 cursor-pointer"
                >
                  Asset <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={sortKey === 'price'}
                    onClick={() => toggleSort('price')}
                    className="flex items-center gap-1 uppercase tracking-wider transition hover:text-slate-700 cursor-pointer"
                  >
                    Price <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <span aria-hidden="true">/</span>
                  <button
                    type="button"
                    aria-pressed={sortKey === 'change'}
                    onClick={() => toggleSort('change')}
                    className="flex items-center gap-1 uppercase tracking-wider transition hover:text-slate-700 cursor-pointer"
                  >
                    Change <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <p className="text-[10px] leading-relaxed text-slate-400">
                Live prices refresh automatically every 2 seconds. An instrument the feed has not priced yet shows “Waiting for live quote” — no price is invented.
              </p>
            </div>
            <div className="lg:max-h-[620px] lg:overflow-y-auto">
              {filteredMarkets.map(q => {
                const isSelected = selectedSymbol === q.symbol;
                const dir = changeDirection(q);
                const priced = hasPrice(q);
                const rowStatus = marketStatus(q.symbol);
                const instrument = MARKET_INSTRUMENT_BY_SYMBOL.get(q.symbol);
                const isFav = favorites.includes(q.symbol);
                const levBadge = instrument
                  ? (instrument.maxLeverage.startsWith('1:') ? `${instrument.maxLeverage.slice(2)}:1` : instrument.maxLeverage)
                  : '';
                return (
                  <div key={q.symbol} className={`flex items-center gap-1 border-b border-slate-100 px-4 transition ${isSelected && pulsingRow !== q.symbol ? 'bg-brand-red/5' : 'hover:bg-[#FAF6EE]'}`}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`Open ${marketDisplaySymbol(q.symbol)} in trading terminal`}
                      onClick={() => setSelectedSymbol(q.symbol)}
                      className="flex min-w-0 flex-1 items-center gap-3 py-3.5 text-left cursor-pointer"
                    >
                      <AssetBrandLogo symbol={q.symbol} size="lg" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[15px] font-black text-slate-900">{marketDisplaySymbol(q.symbol)}</span>
                          {levBadge && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-black text-slate-500" title={instrument ? `Maximum product leverage ${instrument.maxLeverage}` : undefined}>{levBadge}</span>
                          )}
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: rowStatus.open ? '#218653' : '#B78335' }} title={rowStatus.open ? 'Market open' : 'Market closed'} aria-hidden="true" />
                        </span>
                        <span className="block truncate text-xs text-slate-400">{q.name}</span>
                        {!priced && <span className="block text-[10px] font-bold text-amber-600">Waiting for live quote…</span>}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`block text-[15px] font-black term-num ${priced ? 'text-slate-950' : 'text-slate-300'}`}>{formatPrice(q.symbol, q)}</span>
                        <span className={`mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-bold term-num ${dir === 'up' ? 'bg-emerald-50 text-emerald-600' : dir === 'down' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400'}`}>
                          {dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : ''}{formatChange(q)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`${isFav ? 'Remove' : 'Add'} ${marketDisplaySymbol(q.symbol)} ${isFav ? 'from' : 'to'} watchlist`}
                      aria-pressed={isFav}
                      onClick={() => toggleFavorite(q.symbol)}
                      className="grid min-h-10 min-w-10 shrink-0 place-items-center rounded-full p-2 text-slate-300 transition hover:text-amber-500 cursor-pointer"
                    >
                      <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
              {filteredMarkets.length === 0 && (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  No markets match “{marketSearch}”.
                  <button type="button" onClick={() => { setMarketSearch(''); setMarketFilter('All'); }} className="ml-2 font-bold text-brand-red hover:underline">Clear filters</button>
                </div>
              )}
            </div>
          
          </div>

          {/* Instrument specs for the selected symbol */}
          <div className="term-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900">Instrument Specs</h3>
              <span className="text-xs font-bold text-slate-400">{marketDisplaySymbol(selectedSymbol)}</span>
            </div>
            {selectedInstrument ? (
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Contract size</dt>
                  <dd className="font-bold text-slate-800">{selectedInstrument.lotSize.toLocaleString('en-US')} per 1.0 lot</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Minimum trade size</dt>
                  <dd className="font-bold text-slate-800">{selectedInstrument.minVolume} lots</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Maximum leverage</dt>
                  <dd className="font-bold text-slate-800">{selectedInstrument.maxLeverage}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Pip size</dt>
                  <dd className="font-bold text-slate-800">{selectedInstrument.pipSize}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Exchange</dt>
                  <dd className="font-bold text-slate-800">{selectedInstrument.exchange}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Feed source</dt>
                  <dd className="max-w-[55%] truncate font-bold text-slate-800" title={currentQuote?.source || ''}>{currentQuote?.source || 'Waiting for live quote'}</dd>
                </div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <dt className="text-slate-400">Spread</dt>
                  <dd className="font-bold text-slate-800">{formatSpread(selectedSymbol, currentQuote) || 'Not published by feed'}</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-slate-400">Observed range</dt>
                  <dd className="font-bold text-slate-800">
                    {historyMin !== null && historyMax !== null
                      ? `${formatPrice(selectedSymbol, { price: historyMin })} – ${formatPrice(selectedSymbol, { price: historyMax })}`
                      : 'Collecting…'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-xs text-slate-400">Select an instrument to view its specifications.</p>
            )}
            {currentQuote && currentQuote.history.length > 1 && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <HistorySpark history={currentQuote.history} positive={changeDirection(currentQuote) !== 'down'} />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Chart & Order Entry */}
        <div className="lg:col-span-8 min-w-0 flex flex-col gap-4">
          
          {/* Chart Section */}
          <div id="terminal-instrument" className="scroll-mt-24 bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => document.getElementById('markets-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-400 transition hover:text-slate-700 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> All markets
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <AssetBrandLogo symbol={selectedSymbol} size="lg" />
                  <h2 className="text-2xl font-black tracking-tight text-slate-950">{marketDisplaySymbol(selectedSymbol)}</h2>
                  {selectedLeverageBadge && (
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-black text-slate-500" title={selectedInstrument ? `Maximum product leverage ${selectedInstrument.maxLeverage}` : undefined}>{selectedLeverageBadge}</span>
                  )}
                  <button
                    type="button"
                    aria-label={`${favorites.includes(selectedSymbol) ? 'Remove' : 'Add'} ${marketDisplaySymbol(selectedSymbol)} ${favorites.includes(selectedSymbol) ? 'from' : 'to'} watchlist`}
                    aria-pressed={favorites.includes(selectedSymbol)}
                    onClick={() => toggleFavorite(selectedSymbol)}
                    className="rounded-full p-1 text-slate-300 transition hover:text-amber-500 cursor-pointer"
                  >
                    <Star className={`h-5 w-5 ${favorites.includes(selectedSymbol) ? 'fill-amber-400 text-amber-400' : ''}`} aria-hidden="true" />
                  </button>
                  <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500">
                    <span className="h-2 w-2 rounded-full" style={{ background: selectedStatus.open ? '#218653' : '#B78335' }} aria-hidden="true" />
                    {selectedStatus.open ? 'Market open' : 'Market closed'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {currentQuote?.name || selectedSymbol} · {quoteStatusLabel(currentQuote)}
                </p>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black term-num text-slate-950">
                  {currentQuote && hasPrice(currentQuote) ? formatPrice(currentQuote.symbol, currentQuote) : '—'}
                </div>
                <div className={`text-sm font-bold term-num ${changeDirection(currentQuote) === 'up' ? 'text-emerald-600' : changeDirection(currentQuote) === 'down' ? 'text-rose-600' : 'text-slate-400'}`}>
                  {formatChange(currentQuote)}
                </div>
              </div>
            </div>

            {selectedBook.bid !== null && selectedBook.ask !== null ? (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { setTicketSide('SELL'); document.getElementById('terminal-order-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                  className="rounded-2xl bg-[#FFD84D] px-3 py-2.5 text-center transition hover:bg-[#f5cc33] cursor-pointer"
                >
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">sell</span>
                  <span className="block text-lg font-black term-num text-slate-950">{formatPrice(selectedSymbol, { price: selectedBook.bid })}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setTicketSide('BUY'); document.getElementById('terminal-order-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                  className="rounded-2xl bg-[#FFD84D] px-3 py-2.5 text-center transition hover:bg-[#f5cc33] cursor-pointer"
                >
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">buy</span>
                  <span className="block text-lg font-black term-num text-slate-950">{formatPrice(selectedSymbol, { price: selectedBook.ask })}</span>
                </button>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-2xl bg-slate-50 px-3 py-2.5 text-center">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Last price</span>
                  <span className="block text-lg font-black term-num text-slate-950">{currentQuote && hasPrice(currentQuote) ? formatPrice(currentQuote.symbol, currentQuote) : '—'}</span>
                </div>
                <div className="rounded-2xl bg-slate-50 px-3 py-2.5 text-center">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">Spread</span>
                  <span className="block text-lg font-black term-num text-slate-950">{formatSpread(selectedSymbol, currentQuote) || '—'}</span>
                </div>
              </div>
            )}
            {selectedBook.bid === null && (
              <p className="mt-1.5 text-center text-[10px] text-slate-400">This feed publishes last price only — no bid/ask book is shown or implied.</p>
            )}

            {historyMin !== null && historyMax !== null && currentQuote && (
              <div className="mt-4">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                  <span>Observed range</span>
                  <span className="term-num">{formatPrice(selectedSymbol, { price: historyMax })}</span>
                </div>
                <div className="relative mt-1.5 h-1.5 rounded-full bg-slate-100">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-teal-400" style={{ width: `${historyPosPct ?? 0}%` }} />
                  {historyPosPct !== null && (
                    <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-white bg-slate-800 shadow" style={{ left: `${historyPosPct}%` }} aria-hidden="true" />
                  )}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span className="term-num">{formatPrice(selectedSymbol, { price: historyMin })}</span>
                  <span>Today's observed range</span>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                {([['1H', '60'], ['4H', '240'], ['1D', 'D'], ['1W', 'W']] as const).map(([tf, interval]) => (
                  <button type="button" key={tf} aria-pressed={chartInterval === interval} onClick={() => setChartInterval(interval)} className={`px-2 py-1 text-xs font-bold rounded-md cursor-pointer ${chartInterval === interval ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900'}`}>
                    {tf}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => openBotFor(selectedSymbol)} className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer" title={`Run a bot strategy on ${marketDisplaySymbol(selectedSymbol)}`}>
                <Bot className="w-4 h-4" />
                Run bot
              </button>
              <button onClick={() => setIsAlertsOpen(true)} className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer">
                <Bell className="w-4 h-4" />
                Manage Alerts
              </button>
            </div>

            <div className="w-full">
              <TradingViewWidget symbol={selectedSymbol} theme="light" height={420} interval={chartInterval} />
            </div>
          </div>

          {/* Order Entry */}
          <div id="terminal-order-ticket" className="term-ticket">
            <div className="term-ticket-head">
              <p className="term-ticket-title">
                <ShieldCheck size={16} style={{ color: 'var(--term-up)' }} aria-hidden="true" />
                Order ticket
              </p>
              <span className="term-chip">
                <span className="dot" style={{ background: user ? (accountType === 'live' ? '#0B7A4B' : '#D98324') : '#94A3B8' }} aria-hidden="true" />
                {user ? (accountType === 'live' ? 'Live account' : 'Demo account') : 'Sign in to trade'}
              </span>
            </div>

            <div className="flex gap-2 p-3 pb-0" role="group" aria-label="Order side">
              <button
                type="button"
                aria-label="Sell side"
                aria-pressed={ticketSide === 'SELL'}
                onClick={() => setTicketSide('SELL')}
                className={`flex-1 rounded-full py-2.5 text-sm font-black transition cursor-pointer ${ticketSide === 'SELL' ? 'bg-[#E4002E] text-white shadow-sm' : 'bg-slate-100 text-slate-500 hover:text-slate-800'}`}
              >
                Sell
              </button>
              <button
                type="button"
                aria-label="Buy side"
                aria-pressed={ticketSide === 'BUY'}
                onClick={() => setTicketSide('BUY')}
                className={`flex-1 rounded-full py-2.5 text-sm font-black transition cursor-pointer ${ticketSide === 'BUY' ? 'bg-[#1F9D74] text-white shadow-sm' : 'bg-slate-100 text-slate-500 hover:text-slate-800'}`}
              >
                Buy
              </button>
            </div>

            <div className="flex w-full border-b border-slate-100 bg-slate-50/60" role="tablist" aria-label="Trading mode">
              {([['spot', 'Spot · 1:1'], ['leverage', 'Leverage']] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => { setTradingMode(mode); if (mode === 'spot') setLeverage(1); else if (leverage === 1) setLeverage(100); }}
                  aria-pressed={tradingMode === mode}
                  className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${tradingMode === mode ? 'text-brand-red' : 'text-slate-500 hover:text-slate-900'}`}
                >
                  {label}
                </button>
              ))}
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

            <div className="p-4">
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
{marketDisplaySymbol(selectedSymbol)}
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
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Quantity (lots)</label>
                <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-1">
                  <button type="button" aria-label="Decrease lot size" onClick={() => setLotSize(prev => Math.max(0.01, Number((prev - 0.01).toFixed(2))))} className="w-10 h-10 flex items-center justify-center bg-white rounded shadow-sm text-slate-600 font-bold cursor-pointer hover:bg-slate-100">-</button>
                  <div className="flex-1 text-center font-black text-slate-900">{lotSize.toFixed(2)}</div>
                  <button type="button" aria-label="Increase lot size" onClick={() => setLotSize(prev => Number((prev + 0.01).toFixed(2)))} className="w-10 h-10 flex items-center justify-center bg-white rounded shadow-sm text-slate-600 font-bold cursor-pointer hover:bg-slate-100">+</button>
                  <div className="pr-3 text-xs font-bold text-slate-400">lots</div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer text-sm font-bold text-slate-700">
                <input type="checkbox" checked={showSlTp} onChange={event => setShowSlTp(event.target.checked)} className="h-4 w-4 accent-[#E4002E]" />
                Take-profit / Stop-loss
              </label>

              {showSlTp && (
                <>
              <div>
                <div className="flex items-baseline justify-between" style={{ marginBottom: '0.25rem' }}>
                  <label htmlFor="terminal-stop-loss" className="term-eyebrow" style={{ margin: 0 }}>Stop loss</label>
                  <button
                    type="button"
                    onClick={suggestLevels}
                    className="text-[10px] font-semibold"
                    style={{ color: 'var(--term-red)', background: 'none', border: 0, cursor: hasPrice(currentQuote) ? 'pointer' : 'not-allowed' }}
                    disabled={!hasPrice(currentQuote)}
                  >
                    Use market ±0.1%
                  </button>
                </div>
                <div className="flex items-center" style={{ background: '#fff', border: '1px solid var(--term-line)', borderRadius: 10, padding: '0.6rem 0.75rem' }}>
                  <input id="terminal-stop-loss" type="text" inputMode="decimal" value={stopLoss} placeholder="Optional" onChange={(e) => setStopLoss(e.target.value)} className="term-num w-full outline-none" style={{ border: 0, fontSize: '0.9rem' }} />
                  <span className="term-quote-sym" style={{ margin: 0 }}>USD</span>
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between" style={{ marginBottom: '0.25rem' }}>
                  <label htmlFor="terminal-take-profit" className="term-eyebrow" style={{ margin: 0 }}>Take profit</label>
                </div>
                <div className="flex items-center" style={{ background: '#fff', border: '1px solid var(--term-line)', borderRadius: 10, padding: '0.6rem 0.75rem' }}>
                  <input id="terminal-take-profit" type="text" inputMode="decimal" value={takeProfit} placeholder="Optional" onChange={(e) => setTakeProfit(e.target.value)} className="term-num w-full outline-none" style={{ border: 0, fontSize: '0.9rem' }} />
                  <span className="term-quote-sym" style={{ margin: 0 }}>USD</span>
                </div>
              </div>

                </>
              )}

              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-500 uppercase tracking-wider">Exposure</span>
                <span className="font-mono font-bold text-slate-700">
                  {currentQuote && hasPrice(currentQuote)
                    ? `$${(currentQuote.price * lotSize * contractSizeFor(currentQuote.symbol)).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                    : '—'}
                </span>
              </div>

              {tradingMode === 'leverage' ? (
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
              ) : (
                <p className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-[11px] font-semibold text-slate-600" style={{ margin: 0 }}>
                  Spot trading — settles 1:1. Full notional is required, no margin leverage.
                </p>
              )}

              {/* Pre-Trade Risk Indicator Bar */}
              {currentQuote && (() => {
                const mult = contractSizeFor(currentQuote.symbol);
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
                    {maintenanceMode.message || 'Trading is temporarily paused for scheduled maintenance.'}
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

              {/* Spot holding cost, shown before the order is committed. The
                  server recomputes this from the stored open time, so this is a
                  preview only and never the figure that gets settled. */}
              {currentQuote && (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px]">
                  <span className="font-bold text-slate-500 uppercase tracking-wider">Est. daily swap</span>
                  <span className="font-mono font-bold text-slate-700">
                    {(() => {
                      const mult = contractSizeFor(currentQuote.symbol);
                      const base = currentQuote.symbol?.includes('BTC') || currentQuote.symbol?.includes('ETH') ? 0.00035
                        : currentQuote.symbol?.includes('XAU') || currentQuote.symbol?.includes('XAG') ? -0.00018 : -0.00012;
                      const notional = currentQuote.price * lotSize * mult;
                      const value = notional * base;
                      return `${value >= 0 ? '+' : '-'}$${Math.abs(value).toFixed(2)}`;
                    })()}
                  </span>
                </div>
              )}

              {currentQuote && hasPrice(currentQuote) && (() => {
                const reqMargin = (currentQuote.price * lotSize * contractSizeFor(currentQuote.symbol)) / leverage;
                const avail = Math.max(0, activeBalance - marginUsed);
                if (reqMargin <= avail) return null;
                return (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                    <span>Not enough balance to place this trade.</span>
                    <button type="button" onClick={() => setView('funds')} className="shrink-0 underline underline-offset-2 cursor-pointer">Add Funds</button>
                  </div>
                );
              })()}

              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                animate={tradeSuccess ? { backgroundColor: '#10b981', color: '#ffffff' } : {}}
                onClick={() => handleTrade(ticketSide)}
                disabled={Boolean((maintenanceMode?.active && maintenanceMode?.disableTrading !== false) || isPlacingOrder)}
                className={`mt-3 w-full rounded-2xl py-4 text-base font-black text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${ticketSide === 'BUY' ? 'bg-[#1F9D74] hover:bg-[#178a64]' : 'bg-[#E4002E] hover:bg-[#B51632]'}`}
              >
                {isPlacingOrder ? 'Placing order…' : `Place ${ticketSide === 'BUY' ? 'Buy' : 'Sell'} Order`}
              </motion.button>

              {currentQuote && (() => {
                // The feed publishes last price only, so a spread must be shown
                // as unavailable rather than as "0.0999999999985448 pips". The
                // same rule applies to anything derived from a missing price.
                const spreadDisplay = formatSpread(currentQuote.symbol, currentQuote);
                const priceKnown = hasPrice(currentQuote);
                const contractSize = contractSizeFor(currentQuote.symbol);
                const margin = priceKnown ? (currentQuote.price * lotSize * contractSize) / leverage : null;
                return (
                  <div className="pt-4" style={{ borderTop: '1px solid var(--term-line)' }}>
                    <div className="term-row">
                      <span>Margin required</span>
                      <strong>{margin === null ? '—' : `$${margin.toFixed(2)}`}</strong>
                    </div>
                    <div className="term-row">
                      <span>Spread</span>
                      <strong>{spreadDisplay ? `${spreadDisplay} ` : ''}{spreadDisplay ? '' : 'Not published by feed'}</strong>
                    </div>
                    <div className="term-row">
                      <span>Commission</span>
                      <strong>$0.00</strong>
                    </div>
                    <div className="term-row">
                      <span>Available funds</span>
                      <strong>{`$${Math.max(0, activeBalance - marginUsed).toFixed(2)}`}</strong>
                    </div>
                  </div>
                );
              })()}

            </div>
          </div>

          {/* Depth of Market ladder for the selected instrument */}
          <DepthOfMarket
            symbol={selectedSymbol}
            quote={currentQuote}
            volume={lotSize}
            onVolumeChange={setLotSize}
            disabled={Boolean(maintenanceMode?.active && maintenanceMode?.disableTrading !== false)}
            onMarket={(side, levels) => { void handleTrade(side, false, { orderType: 'Market', stopLoss: levels.stopLoss !== undefined ? String(levels.stopLoss) : undefined, takeProfit: levels.takeProfit !== undefined ? String(levels.takeProfit) : undefined }); }}
            onPending={(side, orderType, price, levels) => { void handleTrade(side, false, { orderType: orderType === 'LIMIT' ? 'Limit' : 'Stop', triggerPrice: price, stopLoss: levels.stopLoss !== undefined ? String(levels.stopLoss) : undefined, takeProfit: levels.takeProfit !== undefined ? String(levels.takeProfit) : undefined }); }}
            workingOrders={pendingOrders.filter(order => order.symbol === selectedSymbol).map(order => ({ id: order.id, side: order.side, orderType: order.type === 'Limit' ? 'LIMIT' as const : 'STOP' as const, price: order.price, volume: order.lotSize }))}
            positionLevels={openPositions.filter(pos => pos.symbol === selectedSymbol).map(pos => ({ side: pos.type, stopLoss: pos.sl ?? null, takeProfit: pos.tp ?? null }))}
          />

          {/* Bot strategies for the selected instrument */}
          <div className="term-card" style={{ padding: '1rem 1.15rem' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="term-eyebrow" style={{ margin: '0 0 0.15rem' }}>///BOT STRATEGIES</p>
                <h3 className="term-heading" style={{ fontSize: '1rem' }}>Run a strategy on {marketDisplaySymbol(selectedSymbol)}</h3>
              </div>
              <span className="term-chip">Mandatory SL/TP · risk gates on</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {['Momentum', 'Mean reversion', 'EMA trend', 'Donchian breakout', 'Swing breakout', 'Webhook'].map(strategy => (
                <button key={strategy} type="button" onClick={() => openBotFor(selectedSymbol)} className="rounded-full border px-3.5 py-2 text-xs font-bold transition cursor-pointer hover:border-slate-900 hover:text-slate-900" style={{ borderColor: 'var(--term-line)', color: 'var(--term-muted)' }}>
                  {strategy}
                </button>
              ))}
            </div>
            <p style={{ fontSize: '0.72rem', color: 'var(--term-muted)', margin: '0.6rem 0 0' }}>
              Strategies run server-side in the Trading bot with stop-loss, take-profit and daily risk limits enforced on every signal.
            </p>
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
