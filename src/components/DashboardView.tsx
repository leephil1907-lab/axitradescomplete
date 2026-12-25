import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useTradingEngine, toOrder } from '../hooks/useTradingEngine';
import { motion, AnimatePresence } from 'motion/react';
import { 
  TrendingUp, TrendingDown, DollarSign, ArrowUpRight, ArrowDownRight, Wallet, 
  CreditCard, ShieldCheck, CheckCircle2, Clock, AlertCircle, RefreshCw, 
  Search, Filter, Plus, X, ChevronDown, ChevronRight, Lock, ExternalLink,
  Layers, BarChart2, Activity, Zap, Check, ArrowRight, Award, Users,
  Maximize2, Play, Sliders, AlertTriangle, Bell, Info, Compass, ShieldAlert,
  ChevronUp, Settings, Eye, HelpCircle, Terminal, Radio, Sparkles, Bot, Star, CalendarDays, Minimize2
} from 'lucide-react';
import { TradeOrder, ClosedPosition, ViewType, DisplayCurrency, PriceAlert } from '../types';
import CurrencySelector from './CurrencySelector';
import BalanceHistoryChart from './BalanceHistoryChart';
import TradingViewWidget from './TradingViewWidget';
import DepthOfMarket from './DepthOfMarket';
import RechartsCandlestickChart from './RechartsCandlestickChart';
import AssetBrandLogo from './AssetBrandLogo';
import MarketSessionsPanel from './MarketSessionsPanel';
import MarketDataAttribution from './MarketDataAttribution';
import { marketStatus } from '../lib/marketSessions';
import CopyTradeSection from './CopyTradeSection';
import IdentityVerificationModal from './IdentityVerificationModal';
import { availableQuotePrice, contractSizeFor, marketInstrument, marketQuote, usdConversionRate } from '../lib/market';
import { CANONICAL_INSTRUMENTS } from '../data';
import { formatPrice, quoteBook } from '../lib/quoteDisplay';


interface DashboardViewProps {
  balance: number;
  setBalance: React.Dispatch<React.SetStateAction<number>>;
  liveBalance: number;
  setLiveBalance: React.Dispatch<React.SetStateAction<number>>;
  /** Practice balance. Only demo trades and the demo reset touch this. */
  demoBalance?: number;
  resetDemoAccount?: () => Promise<{ ok: boolean; message: string }>;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  openPositions: TradeOrder[];
  setOpenPositions?: React.Dispatch<React.SetStateAction<TradeOrder[]>>;
  addOpenPosition?: (position: TradeOrder) => Promise<{ ok: boolean; message: string }>;
  closedPositions: ClosedPosition[];
  transactions?: any[];
  user?: any;
  quotes?: Record<string, any>;
  setView: (view: ViewType) => void;
  /** Open the trading bot pre-configured for a symbol. */
  onOpenBot?: (symbol: string) => void;
  openReferModal?: () => void;
  openVoiceModal?: () => void;
  openOnboardingTour?: () => void;
  displayCurrency?: DisplayCurrency;
  setDisplayCurrency?: (curr: DisplayCurrency) => void;
  formatCurrency?: (usdAmount: number, targetCurrency?: DisplayCurrency, decimals?: number) => string;
  convertFromUSD?: (usdAmount: number, targetCurrency?: DisplayCurrency) => number;
}

interface PendingOrder {
  id: string;
  symbol: string;
  type: 'BUY_LIMIT' | 'SELL_LIMIT' | 'BUY_STOP' | 'SELL_STOP';
  volume: number;
  targetPrice: number;
  currentPrice: number;
  timestamp: string;
  sl?: number;
  tp?: number;
}

const INSTRUMENTS = CANONICAL_INSTRUMENTS.map(instrument => ({
  symbol: instrument.symbol,
  name: instrument.displaySymbol,
  full: instrument.name,
  cat: instrument.assetClass,
  baseSpread: instrument.pipSize * 2,
  digits: Math.min(8, Math.max(2, Math.ceil(-Math.log10(instrument.pipSize)))),
  leverage: Number(instrument.maxLeverage.split(':')[1]) || 100,
}));

export default function DashboardView({
  balance,
  setBalance,
  liveBalance,
  setLiveBalance,
  demoBalance = 0,
  resetDemoAccount,
  showToast,
  openPositions: propOpenPositions,
  setOpenPositions,
  addOpenPosition,
  closedPositions,
  transactions = [],
  user,
  quotes = {},
  setView,
  onOpenBot,
  openReferModal,
  openVoiceModal,
  openOnboardingTour,
  displayCurrency = 'USD',
  setDisplayCurrency,
  formatCurrency = (amt) => `$${amt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  convertFromUSD = (amt) => amt
}: DashboardViewProps) {
  /*
   * Live or Demo. The choice is persisted so a reload returns to the same
   * account, but it is only ever a local switch: the server decides which
   * balance a trade settles against from the request it receives.
   */
  const [accountMode, setAccountMode] = useState<'live' | 'demo'>(() => {
    try { return localStorage.getItem('axi_terminal_mode') === 'demo' ? 'demo' : 'live'; } catch { return 'live'; }
  });
  useEffect(() => {
    try { localStorage.setItem('axi_terminal_mode', accountMode); } catch { /* ignore */ }
  }, [accountMode]);

  // Ledger used by the active account mode (demo = practice balance, live = live).
  const ledger = accountMode === 'demo' ? demoBalance : liveBalance;
  const applyLedgerDelta = (delta: number) => {
    const next = accountMode === 'demo' ? setBalance : setLiveBalance;
    next((prev) => Math.max(0, Number(prev || 0) + Number(delta || 0)));
  };
  // Trades closed from this terminal session, merged into the History tab below.
  const [localClosed, setLocalClosed] = useState<ClosedPosition[]>([]);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('EURUSD');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [favoriteSymbols, setFavoriteSymbols] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem('axi-favorite-symbols') || '[]'); } catch { return []; }
  });
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [watchlistSort, setWatchlistSort] = useState<'default' | 'price-desc' | 'price-asc' | 'change-desc' | 'change-asc'>('default');
  const toggleFavorite = useCallback((symbol: string) => {
    setFavoriteSymbols(prev => prev.includes(symbol) ? prev.filter(s => s !== symbol) : [...prev, symbol]);
  }, []);
  useEffect(() => {
    try { window.localStorage.setItem('axi-favorite-symbols', JSON.stringify(favoriteSymbols)); } catch { /* private mode — favorites just won't persist */ }
  }, [favoriteSymbols]);
  const chartViewportRef = useRef<HTMLDivElement>(null);
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsChartFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleChartFullscreen = useCallback(() => {
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => undefined); return; }
    void chartViewportRef.current?.requestFullscreen().catch(() => undefined);
  }, []);
  
  // Terminal Bottom Tab
  const [activeTab, setActiveTab] = useState<'positions' | 'pending' | 'history' | 'alerts' | 'copy_trade' | 'equity_chart' | 'calendar'>('positions');
  
  // Chart Configuration
  const [chartType, setChartType] = useState<'tradingview' | 'candlestick'>('tradingview');
  const [timeframe, setTimeframe] = useState<string>('1H');
  
  // Order Ticket State
  const [orderMode, setOrderMode] = useState<'market' | 'pending'>('market');
  const [pendingType, setPendingType] = useState<'BUY_LIMIT' | 'SELL_LIMIT' | 'BUY_STOP' | 'SELL_STOP'>('BUY_LIMIT');
  const [pendingPrice, setPendingPrice] = useState<string>('');
  const [tradeVolume, setTradeVolume] = useState<number>(0.10);
  const [orderLeverage, setOrderLeverage] = useState<number>(100);
  const [oneClickTrading, setOneClickTrading] = useState<boolean>(false);
  const [lastSide, setLastSide] = useState<'BUY' | 'SELL'>('BUY');
  const [tradingViewInterval, setTradingViewInterval] = useState<string>('D');
  const TIMEFRAME_INTERVALS: Record<string, string> = { '1M': '1', '5M': '5', '15M': '15', '1H': '60', '4H': '240', '1D': 'D' };
  
  // Risk Parameters
  const [enableStopLoss, setEnableStopLoss] = useState<boolean>(false);
  const [stopLossPrice, setStopLossPrice] = useState<string>('');
  const [enableTakeProfit, setEnableTakeProfit] = useState<boolean>(false);
  const [takeProfitPrice, setTakeProfitPrice] = useState<string>('');
  
  // Pending orders are read from the server; they are never reconstructed as
  // browser-only rows that could disappear on refresh or cancel nothing.
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [alertTargetPrice, setAlertTargetPrice] = useState<string>('');

  // Position Modification Modal State
  const [editingPosition, setEditingPosition] = useState<TradeOrder | null>(null);
  const [editSl, setEditSl] = useState<string>('');
  const [editTp, setEditTp] = useState<string>('');
  const [partialVolume, setPartialVolume] = useState<string>('');

  const engine = useTradingEngine(Boolean(user?.id), accountMode);
  const pendingOrders = useMemo<PendingOrder[]>(() => engine.pendingOrders.map((pos) => ({
    id: String(pos.id || ''),
    symbol: String(pos.symbol || ''),
    type: `${pos.side === 'SELL' ? 'SELL' : 'BUY'}_${String(pos.orderType || 'LIMIT').toUpperCase() === 'STOP' ? 'STOP' : 'LIMIT'}` as PendingOrder['type'],
    volume: Number(pos.volume || 0),
    targetPrice: Number(pos.openPrice || 0),
    currentPrice: Number(pos.markPrice || quotes?.[String(pos.symbol)]?.price || 0),
    timestamp: String(pos.openedAt || ''),
    sl: pos.stopLoss ?? undefined,
    tp: pos.takeProfit ?? undefined,
  })), [engine.pendingOrders, quotes]);
  const tradingUnavailable = engine.unavailable;
  const isExecutingTrade = engine.busy;

  /*
   * Signed-out visitors can still try the demo. Their practice tickets live in
   * this tab only; they are never sent to the server and never mix with a real
   * account's book.
   */
  const [demoTickets, setDemoTickets] = useState<TradeOrder[]>([]);

  /**
   * Open positions this terminal renders. The server list is authoritative; the
   * shell's list is the fallback while the first fetch is in flight, or when
   * trading is unavailable.
   */
  const openPositions = useMemo<TradeOrder[]>(() => {
    if (accountMode === 'demo') {
      // Demo shows only demo positions. The live book in the shell is a real
      // account's book and must never be rendered as practice trades.
      if (!user?.id) return demoTickets;
      return engine.positions.map((pos) => toOrder(pos, quotes?.[String(pos.symbol)]));
    }
    if (engine.positions.length) {
      return engine.positions.map((pos) => toOrder(pos, quotes?.[String(pos.symbol)]));
    }
    return propOpenPositions;
  }, [accountMode, engine.positions, quotes, propOpenPositions, user?.id, demoTickets]);

  // Find active instrument definition
  const activeInstrument = useMemo(() => {
    const canonical = marketInstrument(selectedSymbol);
    return INSTRUMENTS.find(i => i.symbol === canonical?.symbol) || INSTRUMENTS[0];
  }, [selectedSymbol]);
  const selectedMarketStatus = useMemo(() => marketStatus(selectedSymbol), [selectedSymbol]);

  // Live Quote for selected symbol
  const activeQuote = useMemo(() => {
    const raw = marketQuote(quotes, selectedSymbol);
    if (raw && Number.isFinite(Number(raw.price)) && Number(raw.price) > 0) {
      const price = Number(raw.price);
      // A last-price response is not an order book. Keep bid/ask and spread
      // nullable so price-only CoinGecko/Yahoo rows render an honest dash.
      const book = quoteBook(raw);
      const pipSize = marketInstrument(selectedSymbol)?.pipSize || 0.0001;
      return {
        price,
        // The feed publishes last price only for most instruments. The ticket
        // shows that last price as the working bid/ask instead of two dashes;
        // the spread stays unknown (null) until a real book arrives.
        bid: book.bid ?? price,
        ask: book.ask ?? price,
        hasBook: book.bid !== null && book.ask !== null,
        spreadPips: book.spread !== null && pipSize > 0
          ? Number((book.spread / pipSize).toFixed(1))
          : null,
        change: typeof raw.change === 'number' && Number.isFinite(raw.change) ? raw.change : 0,
        changeAvailable: raw.changeAvailable === true && typeof raw.change === 'number' && Number.isFinite(raw.change),
        high: Number.isFinite(Number(raw.high)) && Number(raw.high) > 0 ? Number(raw.high) : null,
        low: Number.isFinite(Number(raw.low)) && Number(raw.low) > 0 ? Number(raw.low) : null
      };
    }
    return { price: 0, bid: null, ask: null, hasBook: false, spreadPips: null, change: 0, changeAvailable: false, high: null, low: null };
  }, [quotes, selectedSymbol]);
 
  // Filtered Instruments List (category + search + favorites, then sort;
  // symbols with no live quote always sink to the bottom)
  const filteredInstruments = useMemo(() => {
    const filtered = INSTRUMENTS.filter(inst => {
      const matchCat = categoryFilter === 'All' || inst.cat === categoryFilter;
      const matchSearch = inst.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          inst.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          inst.full.toLowerCase().includes(searchQuery.toLowerCase());
      const matchFav = !showFavoritesOnly || favoriteSymbols.includes(inst.symbol);
      return matchCat && matchSearch && matchFav;
    });
    if (watchlistSort === 'default') return filtered;
    const priceOf = (symbol: string) => {
      const price = Number(marketQuote(quotes, symbol)?.price);
      return Number.isFinite(price) && price > 0 ? price : null;
    };
    const changeOf = (symbol: string) => {
      const raw = marketQuote(quotes, symbol);
      return raw?.changeAvailable === true && typeof raw.change === 'number' && Number.isFinite(raw.change) ? raw.change : null;
    };
    return [...filtered].sort((a, b) => {
      if (watchlistSort === 'price-desc' || watchlistSort === 'price-asc') {
        const pa = priceOf(a.symbol); const pb = priceOf(b.symbol);
        if (pa === null && pb === null) return 0;
        if (pa === null) return 1;
        if (pb === null) return -1;
        return watchlistSort === 'price-desc' ? pb - pa : pa - pb;
      }
      const ca = changeOf(a.symbol); const cb = changeOf(b.symbol);
      if (ca === null && cb === null) return 0;
      if (ca === null) return 1;
      if (cb === null) return -1;
      return watchlistSort === 'change-desc' ? cb - ca : ca - cb;
    });
  }, [categoryFilter, searchQuery, quotes, favoriteSymbols, showFavoritesOnly, watchlistSort]);

  // Calculated Real-Time Metrics
  const currentFloatingProfit = useMemo(() => {
    return openPositions.reduce((acc, pos) => {
      const currentQ = marketQuote(quotes, pos.symbol);
      const curPrice = currentQ?.price || pos.currentPrice || pos.entryPrice;
      const mult = contractSizeFor(pos.symbol);
      const diff = pos.type === 'BUY' ? (curPrice - pos.entryPrice) : (pos.entryPrice - curPrice);
      return acc + (diff * pos.volume * mult);
    }, 0);
  }, [openPositions, quotes]);

  const activeEquity = Math.max(0, ledger + currentFloatingProfit);
  const usedMargin = openPositions.reduce((acc, pos) => {
    const instrument = marketInstrument(pos.symbol);
    const leverage = INSTRUMENTS.find(i => i.symbol === instrument?.symbol)?.leverage
      || (instrument ? Number(instrument.maxLeverage.split(':')[1]) : 500);
    const price = marketQuote(quotes, pos.symbol)?.price || pos.currentPrice || pos.entryPrice || 0;
    return acc + ((price * pos.volume * contractSizeFor(pos.symbol)) / leverage);
  }, 0);
  const freeMargin = Math.max(0, activeEquity - usedMargin);
  const marginLevel = usedMargin > 0 ? ((activeEquity / usedMargin) * 100).toFixed(1) : '999.9';

  // Per-order leverage — mirrors the trading-page pills and the server's
  // allow-list. The margin estimate and the submitted order use the same
  // value (previously the estimate used instrument-max leverage while the
  // order silently went out at 1:100).
  const ORDER_LEVERAGE_OPTIONS = [1, 5, 10, 100, 500];
  const effectiveLeverage = ORDER_LEVERAGE_OPTIONS.includes(orderLeverage) ? orderLeverage : 100;

  // Contract Value & Margin Calculator for current order ticket
  const calculatedMarginRequired = useMemo(() => {
    const instrument = marketInstrument(selectedSymbol);
    const price = availableQuotePrice(quotes, selectedSymbol);
    const conversion = instrument ? usdConversionRate(quotes, instrument.currency) : null;
    if (!instrument || price === null || conversion === null || tradeVolume < 0 || effectiveLeverage <= 0) return null;
    const margin = price * tradeVolume * instrument.lotSize * conversion / effectiveLeverage;
    return Number.isFinite(margin) ? margin : null;
  }, [quotes, tradeVolume, selectedSymbol, effectiveLeverage]);

  const pipValueEst = useMemo(() => {
    const instrument = marketInstrument(selectedSymbol);
    const conversion = instrument ? usdConversionRate(quotes, instrument.currency) : null;
    if (!instrument || conversion === null || tradeVolume < 0) return null;
    const value = tradeVolume * instrument.pipSize * instrument.lotSize * conversion;
    return Number.isFinite(value) ? value : null;
  }, [quotes, tradeVolume, selectedSymbol]);

  /*
   * Execution runs on the server.
   *
   * These handlers used to be stubs: each one toasted "trading is unavailable"
   * and returned false, while /api/trades/open -- margin checks, limit parking,
   * TP/SL validation, locked settlement -- was built and already in use by
   * MarketsView. The dashboard was simply never connected to it.
   *
   * The engine is the only place a position can be created, so this code sends
   * intent and renders the result. A tampered client cannot choose its own fill.
   */

  /**
   * Places a market or limit order; returns true only when the server accepted it.
   *
   * A signed-out demo ticket is the one case that stays in this tab: there is no
   * account to own it, and it must never touch the server or a real ledger.
   */
  const submitOrder = async (type: 'BUY' | 'SELL', options: { orderType?: 'MARKET' | 'LIMIT' | 'STOP'; limitPrice?: number; stopPrice?: number; symbol?: string; price?: number; stopLoss?: number; takeProfit?: number } = {}): Promise<boolean> => {
    const orderSymbol = options.symbol ?? selectedSymbol;
    if (accountMode === 'demo' && !user?.id) {
      if (options.orderType && options.orderType !== 'MARKET') {
        if (showToast) showToast('Sign in to a demo account to place pending orders. No order was created.', 'info');
        return false;
      }
      const price = Number(options.price ?? activeQuote?.price ?? 0);
      if (!Number.isFinite(price) || price <= 0) {
        if (showToast) showToast('No live price is available for this instrument. No demo order was placed.', 'error');
        return false;
      }
      const ticket: TradeOrder = {
        id: 'DEMO-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
        symbol: orderSymbol,
        type,
        entryPrice: price,
        openPrice: price,
        currentPrice: price,
        volume: Number(tradeVolume) || 0.1,
        profit: 0,
        sl: options.stopLoss,
        tp: options.takeProfit,
        timestamp: new Date().toISOString(),
      };
      setDemoTickets(prev => [ticket, ...prev]);
      if (showToast) showToast(`[Demo] ${type} ${ticket.volume} lots ${orderSymbol} opened at ${price}. Practice only — sign in to keep a demo account.`, 'success');
      return true;
    }
    const result = await engine.openOrder({
      symbol: orderSymbol,
      side: type,
      volume: Number(tradeVolume) || 0,
      leverage: effectiveLeverage,
      orderType: options.orderType,
      limitPrice: options.limitPrice,
      stopPrice: options.stopPrice,
      stopLoss: options.stopLoss ?? (enableStopLoss ? Number(stopLossPrice) : undefined),
      takeProfit: options.takeProfit ?? (enableTakeProfit ? Number(takeProfitPrice) : undefined),
    });
    if (showToast) showToast(result.message, result.ok ? 'success' : 'error');
    return result.ok;
  };

  const registerFill = (spec: { symbol: string; type: 'BUY' | 'SELL'; volume: number; entryPrice: number }) =>
    void submitOrder(spec.type);

  const executeMarketOrder = (type: 'BUY' | 'SELL'): boolean => {
    void submitOrder(type);
    return true;
  };

  const handleExecuteMarketOrder = (type: 'BUY' | 'SELL') => {
    setLastSide(type);
    void submitOrder(type);
  };

  /** Closes at the server's mark; the engine computes the realised P&L. */
  const closePositionNow = async (posId: string) => {
    // A signed-out practice ticket has no server row; close it in the tab.
    if (String(posId).startsWith('DEMO-')) {
      setDemoTickets(prev => prev.filter(t => t.id !== posId));
      if (showToast) showToast('[Demo] Practice position closed.', 'success');
      return;
    }
    const result = await engine.closePosition(posId);
    if (showToast) showToast(result.message, result.ok ? 'success' : 'error');
  };

  const handleClosePosition = (posId: string) => {
    void closePositionNow(posId);
  };

  /** Partially closes `volume` lots; the remainder stays open at the same entry/SL/TP. */
  const handlePartialClose = async (posId: string, volume: number) => {
    if (String(posId).startsWith('DEMO-')) {
      if (showToast) showToast('Partial close is available on signed-in accounts. Practice tickets close in full.', 'info');
      return;
    }
    const result = await engine.closePosition(posId, volume);
    if (showToast) showToast(result.message, result.ok ? 'success' : 'error');
    if (result.ok) setEditingPosition(null);
  };

  const handleCloseAllPositions = () => {
    const ids = openPositions.map((p) => p.id).filter(Boolean);
    if (!ids.length) return;
    void (async () => {
      for (const id of ids) {
        if (String(id).startsWith('DEMO-')) setDemoTickets(prev => prev.filter(t => t.id !== id));
        else await engine.closePosition(id);
      }
      if (showToast) showToast(`Closed ${ids.length} position${ids.length === 1 ? '' : 's'}.`, 'success');
    })();
  };

  /** Parks a LIMIT or STOP order with its own trigger semantics. */
  const handlePlacePendingOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const trigger = Number(pendingPrice);
    if (!Number.isFinite(trigger) || trigger <= 0) {
      if (showToast) showToast('Enter a valid trigger price. No order was created.', 'error');
      return;
    }
    const isStop = pendingType.endsWith('_STOP');
    void submitOrder(pendingType.startsWith('SELL') ? 'SELL' : 'BUY', {
      orderType: isStop ? 'STOP' : 'LIMIT',
      limitPrice: isStop ? undefined : trigger,
      stopPrice: isStop ? trigger : undefined,
    });
  };

  const triggerPendingFill = (_pending: PendingOrder) => {
    if (showToast) showToast('Pending orders fill on the server when the market reaches their trigger.', 'info');
  };

  // Pending triggers, stop-loss exits and margin liquidation must be broker-side.
  // No browser timer is permitted to create fills or settle positions.

  // Cancel Pending Order
  const handleCancelPendingOrder = async (id: string) => {
    const result = await engine.cancelPendingOrder(id);
    if (showToast) showToast(result.message, result.ok ? 'success' : 'error');
  };

  // Position changes must be acknowledged by the broker, never edited locally.
  const handleSavePositionEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setEditingPosition(null);
    if (showToast) showToast('Stop Loss and Take Profit changes are currently unavailable for this account.', 'error');
  };

  // Create Price Alert
  const handleCreatePriceAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(alertTargetPrice);
    if (!target || target <= 0) {
      showToast('Please specify target alert price.', 'error');
      return;
    }

    const dir = target >= activeQuote.price ? 'ABOVE' : 'BELOW';
    const newAlert: PriceAlert = {
      id: `ALT-${Math.floor(100000 + Math.random() * 900000)}`,
      symbol: selectedSymbol,
      targetPrice: target,
      condition: dir,
      direction: dir,
      createdAt: new Date().toLocaleTimeString(),
      isTriggered: false,
      active: true
    };

    setPriceAlerts(prev => [newAlert, ...prev]);
    setAlertTargetPrice('');
    showToast(`Price Alert set for ${selectedSymbol} when price crosses ${target}`, 'success');
  };

  // History shown = persisted closed positions + trades closed this session.
  const historyTrades: ClosedPosition[] = [...localClosed, ...(closedPositions || [])];

  return (
    <div className="client-terminal axi-dashboard-screen min-h-screen text-slate-900 flex flex-col font-sans">
      
      {/* 1. TOP INSTITUTIONAL RIBBON / SERVER HEADER */}
      <header className="client-terminal-masthead border-b border-slate-200 px-4 py-3 shrink-0">
        <div className="max-w-[1920px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          
          {/* Left: Server Connection & Account Selector */}
          <div className="flex items-center gap-3.5 flex-wrap">
            <div className="flex items-center gap-2 pr-3.5 border-r border-slate-200">
              <div>
                <h1 className="text-base font-semibold">Trading workspace</h1>
                <p className="text-xs text-slate-600">
                  {tradingUnavailable
                    ? tradingUnavailable
                    : accountMode === 'demo'
                      ? `Demo · practice balance · ${openPositions.length ? `${openPositions.length} open` : 'no open positions'}`
                      : `Live pricing · server-managed account simulation · ${openPositions.length ? `${openPositions.length} open` : 'no open positions'}`}
                </p>
              </div>
            </div>

            {(accountMode === 'demo' || isExecutingTrade) && (
              <div
                className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-amber-800"
                role="status"
                aria-live="polite"
              >
                <ShieldCheck className="h-3 w-3" />
                {isExecutingTrade ? 'Sending order…' : 'Demo account · practice only'}
              </div>
            )}

            {/* Live / Demo switch. Demo fills go to the practice balance, never the real one. */}
            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-black uppercase tracking-wider" role="group" aria-label="Account mode">
              {(['live', 'demo'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAccountMode(mode)}
                  aria-pressed={accountMode === mode}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    accountMode === mode
                      ? mode === 'demo'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {mode === 'demo' ? 'Demo' : 'Live'}
                </button>
              ))}
            </div>

            {accountMode === 'demo' && resetDemoAccount && (
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm('Reset the practice account? Open demo positions will be closed and the practice balance restored. Your real balance is not affected.')) return;
                  const result = await resetDemoAccount();
                  if (showToast) showToast(result.message, result.ok ? 'success' : 'error');
                }}
                className="bg-white hover:bg-slate-50 text-amber-700 border border-amber-300 font-bold text-[10px] uppercase tracking-wider px-2.5 py-1.5 rounded-lg cursor-pointer transition"
              >
                Reset practice
              </button>
            )}

            <div className="flex items-center text-[11px] text-slate-500 gap-2 pl-2">
              <span>Leverage: <strong className="text-slate-700 font-mono">1:{effectiveLeverage}</strong></span>
              <span>•</span>
              <span>Currency: <strong className="text-slate-700 font-mono">{displayCurrency}</strong></span>
            </div>
          </div>

          {/* Center/Right: Account Financial Ledger Ribbon */}
          <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto py-1 text-xs">
            
            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500">
                {accountMode === 'demo' ? 'Practice balance' : 'Account balance'}
              </div>
              <div className="font-mono font-black text-slate-900 text-sm">
                {formatCurrency(ledger)}
              </div>
            </div>

            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500">Equity</div>
              <div className="font-mono font-black text-slate-900 text-sm">
                {formatCurrency(activeEquity)}
              </div>
            </div>

            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500">Floating P/L</div>
              <div className={`font-mono font-black text-sm flex items-center gap-1 ${
                currentFloatingProfit >= 0 ? 'text-emerald-400' : 'text-[#E4002E]'
              }`}>
                {currentFloatingProfit >= 0 ? '+' : ''}${currentFloatingProfit.toFixed(2)}
              </div>
            </div>

            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500">Margin</div>
              <div className="font-mono font-black text-slate-700 text-sm">
                {formatCurrency(usedMargin)}
              </div>
            </div>

            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500">Free Margin</div>
              <div className="font-mono font-black text-slate-700 text-sm">
                {formatCurrency(freeMargin)}
              </div>
            </div>

            <div className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="text-[10px] uppercase font-bold text-slate-500">Margin Level</div>
              <div className="font-mono font-black text-emerald-400 text-sm">
                {marginLevel}%
              </div>
            </div>

            {/* CTAs */}
            <div className="flex items-center gap-2 shrink-0 ml-1">
              <button
                type="button"
                onClick={() => setView('funds')}
                className="bg-[#E4002E] hover:bg-red-700 active:bg-red-800 text-white font-black text-xs uppercase tracking-wider px-3.5 py-2 rounded-lg flex items-center gap-1.5 shadow-md cursor-pointer transition"
              >
                <ArrowDownRight className="w-3.5 h-3.5" />
                <span>Deposit</span>
              </button>

              <button
                type="button"
                onClick={() => setView('funds')}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold text-xs uppercase tracking-wider px-3 py-2 rounded-lg flex items-center gap-1 cursor-pointer transition"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Withdraw</span>
              </button>
            </div>

          </div>

        </div>
      </header>

      {/* Account stat cards — real ledger numbers, no simulated figures */}
      <section className="max-w-[1920px] mx-auto w-full px-4 pt-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-[#ECE9E1] bg-[#ECE9E1] shadow-sm">
          {(() => {
            const txs: any[] = transactions || [];
            const depositTotal = txs
              .filter(t => String(t?.type || '').toUpperCase() === 'DEPOSIT')
              .reduce((sum, t) => sum + Math.abs(Number(t?.amountChange ?? t?.amount ?? 0)), 0);
            const realised = historyTrades.reduce((sum, t) => sum + Number(t.profit || 0), 0);
            const cards = [
              { label: accountMode === 'demo' ? 'Practice balance' : 'Balance', value: formatCurrency(ledger), note: accountMode === 'demo' ? 'Demo account · not real money' : 'Live account' },
              { label: 'Total deposits', value: formatCurrency(depositTotal), note: 'Confirmed funding to date' },
              { label: 'Open positions', value: String(openPositions.length), note: accountMode === 'demo' ? 'Demo orders · practice' : 'Server-managed account positions' },
              { label: 'Realised P/L', value: `${realised >= 0 ? '+' : '−'}${formatCurrency(Math.abs(realised))}`, note: `${historyTrades.length} closed trade${historyTrades.length === 1 ? '' : 's'}` },
            ];
            return cards.map(card => (
              <div key={card.label} className="bg-white px-4 py-2.5">
                <div className="text-[10px] uppercase font-black tracking-wider text-slate-500">{card.label}</div>
                <div className="mt-0.5 font-mono font-black text-slate-950 text-base">{card.value}</div>
                <div className="mt-1 text-[10px] font-semibold text-slate-400">{card.note}</div>
              </div>
            ));
          })()}
        </div>
      </section>

      {/* 2. MAIN 3-COLUMN TRADING TERMINAL WORKSPACE */}
      <div className="flex-1 max-w-[1920px] w-full mx-auto p-2 sm:p-3 grid grid-cols-1 lg:h-[calc(100dvh-230px)] lg:min-h-[560px] lg:grid-cols-12 gap-2.5">
        
        {/* ================= COLUMN 1: MARKET WATCH (3 Cols) ================= */}
        <div className="order-3 lg:order-none lg:col-span-3 bg-white rounded-2xl border border-[#ECE9E1] flex flex-col h-[420px] sm:h-[480px] lg:h-full lg:min-h-0 overflow-hidden shadow-sm">
          
          {/* Search & Header */}
          <div className="p-3 border-b border-slate-200 space-y-2 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#E4002E]" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">Market Watch</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">{filteredInstruments.length} instruments</span>
            </div>

            {/* Search input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search symbol (e.g. EUR, BTC, Gold)..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-700 placeholder-slate-500 outline-none focus:border-[#E4002E]"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar text-[10px]">
              {['All', 'Forex', 'Crypto', 'Commodities', 'Indices', 'Shares'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`inline-flex min-h-9 items-center px-2.5 py-1.5 sm:min-h-0 sm:py-1 rounded-md font-bold uppercase tracking-wider shrink-0 transition-all duration-300 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#E4002E] text-white'
                      : 'bg-slate-50 text-slate-500 hover:text-slate-700 border border-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-3 pb-2">
            <button
              type="button"
              aria-pressed={showFavoritesOnly}
              onClick={() => setShowFavoritesOnly(prev => !prev)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider transition-all duration-300 cursor-pointer sm:min-h-0 ${showFavoritesOnly ? 'bg-amber-400 text-white shadow-sm' : 'border border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-700'}`}
            >
              <Star className={`h-3.5 w-3.5 ${showFavoritesOnly ? 'fill-white' : ''}`} aria-hidden="true" /> Favorites
            </button>
            <div className="relative ml-auto">
              <select
                value={watchlistSort}
                onChange={(event) => setWatchlistSort(event.target.value as typeof watchlistSort)}
                aria-label="Sort watchlist"
                className="min-h-9 appearance-none rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-2.5 pr-8 text-[10px] font-bold text-slate-600 outline-none transition focus:border-[#E4002E] cursor-pointer sm:min-h-0"
              >
                <option value="default">Sort: Default</option>
                <option value="price-desc">Price: High → Low</option>
                <option value="price-asc">Price: Low → High</option>
                <option value="change-desc">Change: Biggest gain</option>
                <option value="change-asc">Change: Biggest fall</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            </div>
          </div>

          {/* Quotes Table Header */}
          <div className="grid grid-cols-12 px-3 py-2 bg-slate-100 border-b border-slate-200 text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">
            <div className="col-span-5">Symbol</div>
            <div className="col-span-3 text-right">Bid</div>
            <div className="col-span-3 text-right">Ask</div>
            <div className="col-span-1 text-right">Spread</div>
          </div>

          <MarketDataAttribution quotes={quotes} symbols={filteredInstruments.map(instrument => instrument.symbol)} className="px-3 pb-2" />

          {/* Quotes Scrollable List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-800/40">
            {filteredInstruments.map((inst) => {
              const raw = marketQuote(quotes, inst.symbol);
              const book = quoteBook(raw);
              const lastPrice = raw && Number(raw.price) > 0 ? Number(raw.price) : null;
              const bid = book.bid ?? lastPrice;
              const ask = book.ask ?? lastPrice;
              const pipSize = marketInstrument(inst.symbol)?.pipSize || inst.baseSpread / 2;
              const spreadPips = book.spread !== null && pipSize > 0
                ? Number((book.spread / pipSize).toFixed(1))
                : null;
              const isSelected = selectedSymbol === inst.symbol;
              const isFavorite = favoriteSymbols.includes(inst.symbol);

              return (
                <div
                  key={inst.symbol}
                  onClick={() => {
                    setSelectedSymbol(inst.symbol);
                    // 1-Click trading: a watchlist tap trades immediately at
                    // the current ticket settings in the last-used direction.
                    if (oneClickTrading && orderMode === 'market') {
                      void submitOrder(lastSide, { symbol: inst.symbol, price: Number(raw?.price) || 0 });
                    }
                  }}
                  className={`grid grid-cols-12 px-3 py-2.5 items-center text-xs transition cursor-pointer select-none ${
                    isSelected
                      ? 'bg-[#E4002E]/10 border-l-2 border-[#E4002E]'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  <div className="col-span-5 flex items-center gap-2">
                    <AssetBrandLogo symbol={inst.symbol} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-slate-700">{inst.symbol}</span>
                        <span className="rounded bg-slate-100 px-1 py-px text-[9px] font-black text-slate-500">1:{inst.leverage}</span>
                      </div>
                      <div className="text-[10px] font-mono font-bold text-slate-600">{raw && Number(raw.price) > 0 ? formatPrice(inst.symbol, raw) : '—'}</div>
                      <div className="text-[9px] text-slate-500 truncate max-w-[90px]">{inst.cat}</div>
                    </div>
                    <button
                      type="button"
                      aria-label={isFavorite ? `Remove ${inst.symbol} from favorites` : `Add ${inst.symbol} to favorites`}
                      aria-pressed={isFavorite}
                      title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                      onClick={(event) => { event.stopPropagation(); toggleFavorite(inst.symbol); }}
                      className="ml-auto shrink-0 rounded-md p-1.5 transition hover:bg-amber-50 cursor-pointer"
                    >
                      <Star className={`h-4 w-4 transition ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="col-span-3 text-right font-mono font-bold text-slate-700">
                    {bid === null ? '—' : bid.toFixed(inst.digits)}
                  </div>

                  <div className="col-span-3 text-right font-mono font-bold text-slate-700">
                    {ask === null ? '—' : ask.toFixed(inst.digits)}
                  </div>

                  <div className="col-span-1 text-right">
                    <span className="text-[10px] font-mono font-black text-amber-400 bg-amber-500/10 px-1 py-0.5 rounded">
                      {spreadPips === null ? '—' : spreadPips.toFixed(1)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* ================= COLUMN 2: CHARTING STATION (6 Cols) ================= */}
        <div className="order-1 lg:order-none lg:col-span-6 bg-white rounded-2xl border border-[#ECE9E1] flex flex-col h-[420px] sm:h-[480px] lg:h-full lg:min-h-0 overflow-hidden shadow-sm">
          
          {/* Chart Top Header Toolbar */}
          <div className="p-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50">
            
            {/* Symbol Title & Live Info */}
            <div className="flex items-center gap-3">
              <AssetBrandLogo symbol={selectedSymbol} size="md" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-black text-slate-900">{selectedSymbol}</h2>
                  <span className="font-mono text-base font-black text-slate-900" aria-label={activeQuote.price > 0 ? `Live price ${activeQuote.price}` : 'Waiting for live price'}>
                    {activeQuote.price > 0 ? activeQuote.price.toFixed(activeInstrument.digits) : '—'}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                    {activeInstrument.cat}
                  </span>
                  <span className={`text-xs font-mono font-black ${
                    activeQuote.changeAvailable && activeQuote.change >= 0 ? 'text-emerald-400' : 'text-[#E4002E]'
                  }`}>
                    {activeQuote.changeAvailable ? `${activeQuote.change >= 0 ? '+' : ''}${activeQuote.change.toFixed(2)}%` : '—'}
                  </span>
                  <span title={selectedMarketStatus.reason} className={`rounded px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${selectedMarketStatus.open ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                    {selectedMarketStatus.open ? 'Market open' : 'Market closed'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {activeInstrument.full} • 24h High: <strong className="text-slate-600 font-mono">{activeQuote.high === null ? '—' : activeQuote.high.toFixed(activeInstrument.digits)}</strong> • Low: <strong className="text-slate-600 font-mono">{activeQuote.low === null ? '—' : activeQuote.low.toFixed(activeInstrument.digits)}</strong>
                </div>
              </div>
            </div>

            {/* Timeframe & Chart Style Switcher */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => { if (onOpenBot) onOpenBot(selectedSymbol); else setView('bot'); }}
                className="flex min-h-9 items-center gap-1.5 rounded-lg bg-[#131316] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-white transition-all duration-300 hover:bg-slate-800 cursor-pointer sm:min-h-0"
                title={`Run a bot strategy on ${selectedSymbol}`}
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                Run bot
              </button>
              <div className="flex items-center bg-slate-50 rounded-lg p-0.5 border border-slate-200 text-[10px] font-bold">
                {['1M', '5M', '15M', '1H', '4H', '1D'].map((tf) => (
                  <button
                    key={tf}
                    onClick={() => { setTimeframe(tf); setTradingViewInterval(TIMEFRAME_INTERVALS[tf] ?? 'D'); }}
                    className={`min-h-9 px-2.5 py-1.5 sm:min-h-0 sm:px-2 sm:py-1 rounded transition-all duration-300 cursor-pointer ${
                      timeframe === tf
                        ? 'bg-[#E4002E] text-white font-black'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>

              <div className="flex items-center bg-slate-50 rounded-lg p-0.5 border border-slate-200 text-[10px]">
                <button
                  onClick={() => setChartType('tradingview')}
                  className={`min-h-9 px-2.5 py-1.5 sm:min-h-0 sm:px-2 sm:py-1 rounded font-bold transition-all duration-300 cursor-pointer ${
                    chartType === 'tradingview' ? 'bg-slate-900 text-white font-black' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  TradingView
                </button>
                <button
                  onClick={() => setChartType('candlestick')}
                  className={`min-h-9 px-2.5 py-1.5 sm:min-h-0 sm:px-2 sm:py-1 rounded font-bold transition-all duration-300 cursor-pointer ${
                    chartType === 'candlestick' ? 'bg-slate-900 text-white font-black' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Candles
                </button>
              </div>

              <button
                type="button"
                onClick={toggleChartFullscreen}
                title={isChartFullscreen ? 'Exit fullscreen' : 'Fullscreen chart'}
                aria-label={isChartFullscreen ? 'Exit fullscreen chart' : 'Fullscreen chart'}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-600 transition-all duration-300 hover:border-[#E4002E]/40 hover:text-[#E4002E] cursor-pointer sm:min-h-0"
              >
                {isChartFullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
                <span className="hidden xl:inline">{isChartFullscreen ? 'Exit' : 'Expand'}</span>
              </button>
            </div>

          </div>

          {/* Active Chart Viewport */}
          <div ref={chartViewportRef} className="flex-1 w-full relative bg-[#0B0F17]">
            {chartType === 'tradingview' ? (
              <TradingViewWidget 
                symbol={selectedSymbol} 
                theme="dark" 
                height="100%" 
                autosize 
                interval={tradingViewInterval}
              />
            ) : (
              <div className="h-full p-2">
                <RechartsCandlestickChart 
                  symbol={selectedSymbol} 
                  currentPrice={activeQuote.price}
                  height={500}
                />
              </div>
            )}

            {/* Active Floating Position Pill on Chart */}
            {openPositions.filter(p => p.symbol === selectedSymbol).length > 0 && (
              <div className="absolute top-3 left-3 bg-[#141B26]/90 border border-slate-700 rounded-lg px-3 py-1.5 backdrop-blur-md text-[11px] shadow-sm flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="font-bold text-slate-200">Active Trade Open:</span>
                <span className="font-mono text-emerald-400 font-black">
                  {openPositions.filter(p => p.symbol === selectedSymbol).reduce((acc, p) => acc + p.volume, 0).toFixed(2)} Lot(s)
                </span>
              </div>
            )}
          </div>

        </div>

        {/* ================= COLUMN 3: ORDER EXECUTION TICKET (3 Cols) ================= */}
        <div className="order-2 lg:order-none lg:col-span-3 bg-white rounded-2xl border border-[#ECE9E1] flex flex-col h-[420px] sm:h-[480px] lg:h-full lg:min-h-0 overflow-hidden shadow-sm p-3.5">
          
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
            
            {/* Header with 1-Click Toggle */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#E4002E]" />
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">Order Ticket</span>
              </div>

              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="text-slate-500">1-Click</span>
                <button
                  type="button"
                  aria-pressed={oneClickTrading}
                  title={oneClickTrading ? '1-Click on — tapping a watchlist row trades instantly in the last direction' : '1-Click off — tapping a watchlist row only selects the instrument'}
                  onClick={() => {
                    const next = !oneClickTrading;
                    setOneClickTrading(next);
                    showToast(next ? '1-Click trading on — tap a watchlist row to trade instantly at ticket settings.' : '1-Click trading off.', 'info');
                  }}
                  className={`w-7 h-4 rounded-full transition relative cursor-pointer ${
                    oneClickTrading ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <div className={`w-3 h-3 rounded-full bg-white transition absolute top-0.5 ${
                    oneClickTrading ? 'left-3.5' : 'left-0.5'
                  }`} />
                </button>
              </div>
            </div>

            {/* Market vs Pending Order Tabs */}
            <div className="grid grid-cols-2 gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setOrderMode('market')}
                className={`py-1.5 rounded font-bold uppercase tracking-wider text-[11px] transition cursor-pointer ${
                  orderMode === 'market' ? 'bg-slate-900 text-white font-black' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Market Order
              </button>
              <button
                type="button"
                onClick={() => setOrderMode('pending')}
                className={`py-1.5 rounded font-bold uppercase tracking-wider text-[11px] transition cursor-pointer ${
                  orderMode === 'pending' ? 'bg-slate-900 text-white font-black' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Pending Order
              </button>
            </div>

            {/* DUAL BUY / SELL BOX (Market Mode) */}
            {orderMode === 'market' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  
                  {/* SELL BUTTON */}
                  <button
                    type="button"
                    disabled={isExecutingTrade || activeQuote.price <= 0}
                    onClick={() => handleExecuteMarketOrder('SELL')}
                    className="bg-[#E4002E]/15 hover:bg-[#E4002E]/25 border-2 border-[#E4002E] active:scale-98 rounded-xl p-3 text-left transition cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#E4002E]">
                      <span>SELL</span>
                      <TrendingDown className="w-3.5 h-3.5" />
                    </div>
                    <div className="font-mono font-black text-lg text-slate-900 mt-1 group-hover:text-[#E4002E] transition">
                      {activeQuote.bid === null ? '—' : activeQuote.bid.toFixed(activeInstrument.digits)}
                    </div>
                    <div className="text-[9px] text-slate-500 font-medium">{activeQuote.hasBook ? 'Bid' : 'Est. bid · last price'}</div>
                  </button>

                  {/* BUY BUTTON */}
                  <button
                    type="button"
                    disabled={isExecutingTrade || activeQuote.price <= 0}
                    onClick={() => handleExecuteMarketOrder('BUY')}
                    className="bg-emerald-500/15 hover:bg-emerald-500/25 border-2 border-emerald-500 active:scale-98 rounded-xl p-3 text-left transition cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-400">
                      <span>BUY</span>
                      <TrendingUp className="w-3.5 h-3.5" />
                    </div>
                    <div className="font-mono font-black text-lg text-slate-900 mt-1 group-hover:text-emerald-400 transition">
                      {activeQuote.ask === null ? '—' : activeQuote.ask.toFixed(activeInstrument.digits)}
                    </div>
                    <div className="text-[9px] text-slate-500 font-medium">{activeQuote.hasBook ? 'Ask' : 'Est. ask · last price'}</div>
                  </button>

                </div>

                {/* Central Spread Badge */}
                <div className="text-center">
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded-full">
                    Spread: <strong className="text-amber-400">{activeQuote.spreadPips === null ? '—' : `${activeQuote.spreadPips} pips`}</strong>
                  </span>
                </div>
              </div>
            ) : (
              /* PENDING ORDER FORM */
              <div className="space-y-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  {(['BUY_LIMIT', 'SELL_LIMIT', 'BUY_STOP', 'SELL_STOP'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPendingType(t)}
                      className={`py-1 rounded font-bold uppercase transition cursor-pointer ${
                        pendingType === t ? 'bg-[#E4002E] text-white' : 'bg-slate-100 text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      {t.replace('_', ' ')}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-1">Trigger Price:</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={pendingPrice}
                    onChange={(e) => setPendingPrice(e.target.value)}
                    placeholder={`Current: ${activeQuote.price}`}
                    className="w-full bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-mono outline-none focus:border-[#E4002E]"
                  />
                </div>
              </div>
            )}

            {/* LOT SIZE / VOLUME SIZER */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                <span>Volume (Lots):</span>
                <span className="font-mono text-slate-500">{tradeVolume.toFixed(2)} Lot ({tradeVolume * contractSizeFor(selectedSymbol)} Units)</span>
              </div>
              
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTradeVolume(prev => Math.max(0.01, Number((prev - 0.05).toFixed(2))))}
                  className="min-h-10 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all duration-300 cursor-pointer"
                >
                  -0.05
                </button>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="50"
                  value={tradeVolume}
                  onChange={(e) => setTradeVolume(Math.max(0.01, parseFloat(e.target.value) || 0.01))}
                  className="flex-1 bg-slate-50 border border-slate-200 rounded-lg py-1.5 text-center font-mono font-black text-sm text-slate-900 outline-none focus:border-[#E4002E]"
                />
                <button
                  type="button"
                  onClick={() => setTradeVolume(prev => Number((prev + 0.05).toFixed(2)))}
                  className="min-h-10 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all duration-300 cursor-pointer"
                >
                  +0.05
                </button>
              </div>

              {/* Quick Volume Preset Pills */}
              <div className="flex items-center gap-1 mt-1.5 text-[10px] font-mono">
                {[0.01, 0.05, 0.10, 0.50, 1.00].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setTradeVolume(v)}
                    className={`flex min-h-9 flex-1 items-center justify-center py-1 sm:min-h-0 rounded bg-slate-50 hover:bg-slate-100 border transition-all duration-300 cursor-pointer ${
                      tradeVolume === v ? 'border-[#E4002E] text-[#E4002E] font-black' : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    {v.toFixed(2)}
                  </button>
                ))}
              </div>
            </div>

            {/* LEVERAGE — sent with the order; Req. Margin below uses it */}
            <div className="mt-3">
              <span className="text-[11px] font-bold text-slate-700">Leverage</span>
              <div className="mt-1.5 flex gap-1" role="group" aria-label="Order leverage">
                {[1, 5, 10, 100, 500].map(lev => (
                  <button
                    key={lev}
                    type="button"
                    aria-pressed={effectiveLeverage === lev}
                    onClick={() => setOrderLeverage(lev)}
                    className={`min-h-9 flex-1 rounded border px-1 py-1.5 text-[11px] font-bold transition-all duration-300 cursor-pointer sm:min-h-0 ${effectiveLeverage === lev ? 'border-[#E4002E] bg-[#E4002E] text-white' : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'}`}
                  >
                    {lev}x
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] leading-4 text-slate-400">Sent with your order — required margin updates instantly. Higher leverage magnifies both gains and losses.</p>
            </div>

            {/* STOP LOSS & TAKE PROFIT TOGGLES */}
            <div className="space-y-2 pt-1 border-t border-slate-200">
              
              {/* SL */}
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-slate-600 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableStopLoss}
                    onChange={(e) => setEnableStopLoss(e.target.checked)}
                    className="accent-[#E4002E]"
                  />
                  <span>Stop Loss (SL)</span>
                </label>
                {enableStopLoss && (
                  <input
                    type="number"
                    step="0.0001"
                    value={stopLossPrice}
                    onChange={(e) => setStopLossPrice(e.target.value)}
                    placeholder="Rate"
                    className="w-24 bg-slate-50 border border-slate-200 rounded px-2 py-0.5 text-xs text-slate-900 font-mono outline-none"
                  />
                )}
              </div>

              {/* TP */}
              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 text-slate-600 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableTakeProfit}
                    onChange={(e) => setEnableTakeProfit(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  <span>Take Profit (TP)</span>
                </label>
                {enableTakeProfit && (
                  <input
                    type="number"
                    step="0.0001"
                    value={takeProfitPrice}
                    onChange={(e) => setTakeProfitPrice(e.target.value)}
                    placeholder="Rate"
                    className="w-24 bg-slate-50 border border-slate-200 rounded px-2 py-0.5 text-xs text-slate-900 font-mono outline-none"
                  />
                )}
              </div>

            </div>

          </div>

          {/* Bottom Execution Breakdown & Pending Button */}
          <div className="pt-2 border-t border-slate-200 space-y-2 text-[10px]">
            <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 space-y-1 text-slate-500 font-mono">
              <div className="flex justify-between">
                <span>Req. Margin:</span>
                <span className="text-slate-700 font-bold">{calculatedMarginRequired === null ? '—' : `$${calculatedMarginRequired.toFixed(2)} USD`}</span>
              </div>
              <div className="flex justify-between">
                <span>Pip Value:</span>
                <span className="text-slate-700 font-bold">{pipValueEst === null ? '—' : `$${pipValueEst.toFixed(2)} / pip`}</span>
              </div>
            </div>

            {orderMode === 'pending' && (
              <button
                type="button"
                onClick={handlePlacePendingOrder}
                className="w-full bg-[#E4002E] hover:bg-red-700 active:bg-red-800 text-white font-black py-2.5 rounded-lg text-xs uppercase tracking-wider transition cursor-pointer shadow-md"
              >
                Place Pending Order
              </button>
            )}
          </div>

          <div className="mt-3 max-h-[42%] shrink-0 overflow-y-auto border-t border-slate-200 pt-3" aria-label="Global market sessions">
            <MarketSessionsPanel
              quotes={quotes}
              onTrade={(symbol) => setSelectedSymbol(symbol)}
              onBot={(symbol) => { if (onOpenBot) onOpenBot(symbol); else setView('bot'); }}
            />
          </div>

        </div>

      </div>

      {/* Depth of Market ladder for the selected instrument */}
      <section className="max-w-[1920px] mx-auto w-full px-2 sm:px-3 pb-2" aria-label="Depth of market">
        <DepthOfMarket
          className="max-w-[480px]"
          symbol={selectedSymbol}
          quote={quotes ? marketQuote(quotes, selectedSymbol) : undefined}
          volume={Number(tradeVolume) || 0.1}
          onVolumeChange={(value) => setTradeVolume(value)}
          disabled={isExecutingTrade}
          onMarket={(side, levels) => { setLastSide(side); void submitOrder(side, { orderType: 'MARKET', stopLoss: levels.stopLoss, takeProfit: levels.takeProfit }); }}
          onPending={(side, orderType, price, levels) => { void submitOrder(side, orderType === 'LIMIT' ? { orderType: 'LIMIT', limitPrice: price, stopLoss: levels.stopLoss, takeProfit: levels.takeProfit } : { orderType: 'STOP', stopPrice: price, stopLoss: levels.stopLoss, takeProfit: levels.takeProfit }); }}
          workingOrders={pendingOrders.filter(order => order.symbol === selectedSymbol).map(order => ({ id: order.id, side: order.type.startsWith('BUY') ? 'BUY' as const : 'SELL' as const, orderType: order.type.endsWith('STOP') ? 'STOP' as const : 'LIMIT' as const, price: order.targetPrice, volume: order.volume }))}
          positionLevels={openPositions.filter(pos => pos.symbol === selectedSymbol).map(pos => ({ side: pos.type, stopLoss: pos.sl ?? null, takeProfit: pos.tp ?? null }))}
        />
      </section>

      {/* 3. BOTTOM FULL-WIDTH TERMINAL WORKSPACE (LEDGER & ANALYTICS) */}
      <div className="max-w-[1920px] w-full mx-auto p-2 sm:p-3 flex-1 flex flex-col">
        <div className="bg-white rounded-xl border border-slate-200 flex-1 flex flex-col overflow-hidden shadow-sm min-h-[340px]">
          
          {/* Terminal Tabs Bar */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 pt-2 overflow-x-auto gap-2">
            <div className="flex items-center gap-1">
              
              <button
                type="button"
                onClick={() => setActiveTab('positions')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'positions'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Open Positions ({openPositions.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pending')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'pending'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Pending Orders ({pendingOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'history'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Trade History ({historyTrades.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('alerts')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'alerts'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Price Alerts ({priceAlerts.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('copy_trade')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'copy_trade'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Copy Trading</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('equity_chart')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'equity_chart'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>Equity Growth</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className={`pb-2.5 px-3 text-xs font-black uppercase tracking-wider border-b-2 transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeTab === 'calendar'
                    ? 'border-[#E4002E] text-[#E4002E]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Calendar</span>
              </button>

            </div>

            {/* Action for Positions Tab */}
            {activeTab === 'positions' && openPositions.length > 0 && (
              <button
                type="button"
                onClick={handleCloseAllPositions}
                className="mb-2 bg-[#E4002E]/20 hover:bg-[#E4002E]/30 text-[#E4002E] border border-[#E4002E]/40 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-lg transition cursor-pointer"
              >
                Close All ({openPositions.length})
              </button>
            )}
          </div>

          {/* TAB 1: OPEN POSITIONS TABLE */}
          {activeTab === 'positions' && (
            <div className="flex-1 overflow-x-auto">
              {openPositions.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <Activity className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-600">No Active Positions</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Select an instrument from Market Watch and submit an order to create a server-managed account position. This terminal is not connected to an external execution broker.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Ticket</th>
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Volume</th>
                      <th className="py-2.5 px-3">Open Price</th>
                      <th className="py-2.5 px-3">Current Price</th>
                      <th className="py-2.5 px-3">S/L</th>
                      <th className="py-2.5 px-3">T/P</th>
                      <th className="py-2.5 px-3">Swap</th>
                      <th className="py-2.5 px-3">Floating P/L ($)</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {openPositions.map((pos) => {
                      const isDemoTicket = accountMode === 'demo';
                      const curQuote = marketQuote(quotes, pos.symbol);
                      const curPrice = curQuote?.price || pos.currentPrice || pos.entryPrice;
                      const mult = contractSizeFor(pos.symbol);
                      const diff = pos.type === 'BUY' ? (curPrice - pos.entryPrice) : (pos.entryPrice - curPrice);
                      const pnl = diff * pos.volume * mult;

                      return (
                        <tr key={pos.id} className="hover:bg-slate-100 transition">
                          <td className="py-2.5 px-3 font-mono text-slate-500">
                            {pos.id}
                            {isDemoTicket && (
                              <span className="ml-2 align-middle text-[9px] font-black uppercase tracking-wider text-amber-700 bg-amber-100 border border-amber-200 px-1.5 py-0.5 rounded">
                                Demo
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-extrabold text-slate-900 flex items-center gap-1.5">
                            <AssetBrandLogo symbol={pos.symbol} size="sm" />
                            <span>{pos.symbol}</span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              pos.type === 'BUY' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#E4002E]/15 text-[#E4002E]'
                            }`}>
                              {pos.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">{pos.volume.toFixed(2)} Lot</td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">{pos.entryPrice.toFixed(4)}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-700 font-bold">{curPrice.toFixed(4)}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{pos.sl ? pos.sl.toFixed(4) : '-'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{pos.tp ? pos.tp.toFixed(4) : '-'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">$0.00</td>
                          <td className={`py-2.5 px-3 font-mono font-black text-sm ${
                            pnl >= 0 ? 'text-emerald-400' : 'text-[#E4002E]'
                          }`}>
                            {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPosition(pos);
                                setEditSl(pos.sl ? String(pos.sl) : '');
                                setEditTp(pos.tp ? String(pos.tp) : '');
                                setPartialVolume('');
                              }}
                              className="inline-flex min-h-8 items-center bg-slate-100 hover:bg-slate-200 text-slate-600 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all duration-300 cursor-pointer"
                            >
                              Modify
                            </button>
                            <button
                              type="button"
                              onClick={() => handleClosePosition(pos.id)}
                              className="inline-flex min-h-8 items-center bg-[#E4002E]/20 hover:bg-[#E4002E]/30 text-[#E4002E] px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-all duration-300 cursor-pointer"
                            >
                              Close
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* TAB 2: PENDING ORDERS TABLE */}
          {activeTab === 'pending' && (
            <div className="flex-1 overflow-x-auto">
              {pendingOrders.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <Clock className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-600">No Pending Orders</h4>
                  <p className="text-xs text-slate-500 mt-1">Use the Pending Order mode in the Order Ticket to set limit or stop triggers.</p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Order #</th>
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Volume</th>
                      <th className="py-2.5 px-3">Trigger Price</th>
                      <th className="py-2.5 px-3">Market Price</th>
                      <th className="py-2.5 px-3">Placed Time</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {pendingOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-slate-100 transition">
                        <td className="py-2.5 px-3 font-mono text-slate-500">{ord.id}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{ord.symbol}</td>
                        <td className="py-2.5 px-3 font-bold text-amber-400">{ord.type.replace('_', ' ')}</td>
                        <td className="py-2.5 px-3 font-mono">{ord.volume.toFixed(2)} Lot</td>
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{ord.targetPrice.toFixed(4)}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">{activeQuote.price.toFixed(4)}</td>
                        <td className="py-2.5 px-3 text-slate-500">{ord.timestamp}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleCancelPendingOrder(ord.id)}
                            className="bg-slate-100 hover:bg-[#E4002E]/20 hover:text-[#E4002E] text-slate-600 px-2.5 py-1 rounded text-[10px] font-bold transition cursor-pointer"
                          >
                            Cancel
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* TAB 3: CLOSED HISTORY */}
          {activeTab === 'history' && (
            <div className="flex-1 overflow-x-auto">
              {historyTrades.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <CheckCircle2 className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                  <h4 className="text-sm font-bold text-slate-600">No Closed Trades Yet</h4>
                  <p className="text-xs text-slate-500 mt-1">Close an open position and the settled trade will appear here.</p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase tracking-wider text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Ticket</th>
                      <th className="py-2.5 px-3">Symbol</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Volume</th>
                      <th className="py-2.5 px-3">Open Price</th>
                      <th className="py-2.5 px-3">Close Price</th>
                      <th className="py-2.5 px-3">Closed Time</th>
                      <th className="py-2.5 px-3 text-right">Realized Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-medium">
                    {historyTrades.map((item, idx) => {
                      const openP = item.openPrice ?? item.entryPrice;
                      const closeP = item.closePrice ?? item.exitPrice;
                      const closedAt = item.closeTime || item.exitTime || 'Today';
                      return (
                        <tr key={item.id || idx} className="hover:bg-slate-100 transition">
                          <td className="py-2.5 px-3 font-mono text-slate-500">{item.id || `CLO-${idx}`}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{item.symbol}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              item.type === 'BUY' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#E4002E]/15 text-[#E4002E]'
                            }`}>
                              {item.type}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono">{item.volume.toFixed(2)} Lot</td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">{openP ? openP.toFixed(4) : '-'}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">{closeP ? closeP.toFixed(4) : '-'}</td>
                          <td className="py-2.5 px-3 text-slate-500">{closedAt}</td>
                          <td className={`py-2.5 px-3 font-mono font-black text-right ${
                            item.profit >= 0 ? 'text-emerald-400' : 'text-[#E4002E]'
                          }`}>
                            {item.profit >= 0 ? '+' : ''}${item.profit.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* TAB 4: PRICE ALERTS */}
          {activeTab === 'alerts' && (
            <div className="p-4 flex-1">
              <form onSubmit={handleCreatePriceAlert} className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 max-w-xl mb-4">
                <span className="text-xs font-bold text-slate-600">Set Alert for {selectedSymbol}:</span>
                <input
                  type="number"
                  step="0.0001"
                  value={alertTargetPrice}
                  onChange={(e) => setAlertTargetPrice(e.target.value)}
                  placeholder={`Current: ${activeQuote.price}`}
                  className="bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg text-xs text-slate-900 font-mono flex-1 outline-none"
                />
                <button
                  type="submit"
                  className="bg-[#E4002E] hover:bg-red-700 text-white text-xs font-black uppercase px-4 py-1.5 rounded-lg cursor-pointer transition"
                >
                  Add Alert
                </button>
              </form>

              {priceAlerts.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-500">
                  No active price alerts set.
                </div>
              ) : (
                <div className="space-y-2">
                  {priceAlerts.map(alt => (
                    <div key={alt.id} className="flex items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                      <div>
                        <strong className="text-slate-900">{alt.symbol}</strong> triggers when price goes <span className="font-bold text-amber-400">{alt.direction}</span> <strong className="font-mono text-slate-700">{alt.targetPrice}</strong>
                      </div>
                      <button
                        onClick={() => setPriceAlerts(prev => prev.filter(a => a.id !== alt.id))}
                        className="text-slate-500 hover:text-[#E4002E] text-[10px] uppercase font-bold"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: COPY TRADING */}
          {activeTab === 'copy_trade' && (
            <div className="p-4 flex-1 overflow-y-auto">
              <CopyTradeSection 
                activeBalance={ledger}
                accountMode={accountMode}
                openPositions={openPositions}
                addOpenPosition={addOpenPosition}
                setOpenPositions={setOpenPositions}
                showToast={showToast}
                quotes={quotes}
                formatCurrency={formatCurrency}
              />
            </div>
          )}

          {/* TAB 6: EQUITY GROWTH CHART */}
          {activeTab === 'equity_chart' && (
            <div className="p-4 flex-1 h-[280px]">
              <BalanceHistoryChart 
                activeBalance={ledger}
                closedPositions={closedPositions}
                transactions={transactions}
                user={user}
                accountMode={accountMode}
              />
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="flex-1 overflow-hidden p-3">
              <iframe
                title="Economic calendar"
                src="https://www.tradingview-widget.com/embed-widget/events/?colorTheme=light&isTransparent=true&width=100%25&height=100%25&locale=en"
                className="h-[420px] w-full rounded-xl border border-slate-200 bg-white"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-popups"
              />
              <p className="mt-2 text-[11px] leading-4 text-slate-500">
                High-impact releases can widen spreads and spike volatility — check the calendar before placing pending orders.{' '}
                <a className="font-bold text-[#E4002E] underline underline-offset-2 hover:text-[#B51632]" href="https://www.tradingview.com/economic-calendar/" target="_blank" rel="noopener noreferrer">Open the full TradingView calendar</a>
              </p>
            </div>
          )}

          {/* Terminal Bottom Status Bar */}
          <div className="bg-slate-50 border-t border-slate-200 px-3 py-1.5 flex items-center justify-between text-[10px] text-slate-500 font-mono shrink-0">
            <div className="flex items-center gap-3">
              <span>
                Order execution:{' '}
                {accountMode === 'demo' ? (
                  <strong className="text-amber-700">Demo · practice fills</strong>
                ) : tradingUnavailable ? (
                  <strong className="text-amber-700">Unavailable</strong>
                ) : (
                  <strong className="text-emerald-700">Live</strong>
                )}
              </span>
              <span>•</span>
              <span>Open Lots: <strong className="text-slate-700">{openPositions.reduce((acc, p) => acc + p.volume, 0).toFixed(2)}</strong></span>
            </div>
            <div>
              <span>Platform Time: {new Date().toUTCString().substring(17, 25)} UTC</span>
            </div>
          </div>

        </div>
      </div>

      {/* POSITION MODIFY MODAL (SL / TP) */}
      <AnimatePresence>
        {editingPosition && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-2xl p-5 max-w-sm w-full shadow-2xl text-slate-700 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-black uppercase text-slate-900">
                  Modify Position #{editingPosition.id}
                </h3>
                <button onClick={() => setEditingPosition(null)} className="text-slate-500 hover:text-slate-900 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="text-xs space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex justify-between">
                  <span className="text-slate-500">Symbol / Type:</span>
                  <span className="font-bold text-slate-900">{editingPosition.symbol} ({editingPosition.type})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Entry Price:</span>
                  <span className="font-mono text-slate-700">{editingPosition.entryPrice.toFixed(4)}</span>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#E4002E]/25 bg-red-50/60 p-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>Partial close (lots)</span>
                  <span className="font-mono text-slate-500">Open: {editingPosition.volume}</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={editingPosition.volume}
                    value={partialVolume}
                    onChange={(e) => setPartialVolume(e.target.value)}
                    placeholder="e.g. 0.05"
                    aria-label="Partial close volume in lots"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:border-[#E4002E]"
                  />
                  <button
                    type="button"
                    disabled={!partialVolume || Number(partialVolume) <= 0 || Number(partialVolume) >= editingPosition.volume}
                    onClick={() => void handlePartialClose(editingPosition.id, Number(partialVolume))}
                    className="shrink-0 rounded-lg bg-white px-3 py-2 text-[11px] font-black uppercase text-[#E4002E] ring-1 ring-inset ring-[#E4002E]/40 transition hover:bg-[#E4002E] hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    Close partial
                  </button>
                </div>
                <p className="text-[10px] leading-4 text-slate-500">Closes part of the position at the live price and banks that share of P&amp;L; the rest stays open with the same entry, SL and TP.</p>
              </div>

              <form onSubmit={handleSavePositionEdit} className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 block mb-1">Stop Loss Price (SL):</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editSl}
                    onChange={(e) => setEditSl(e.target.value)}
                    placeholder="e.g. 1.0800"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:border-[#E4002E]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-500 block mb-1">Take Profit Price (TP):</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editTp}
                    onChange={(e) => setEditTp(e.target.value)}
                    placeholder="e.g. 1.0950"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingPosition(null)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 rounded-xl text-xs uppercase cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 bg-[#E4002E] hover:bg-red-700 text-white font-black py-2 rounded-xl text-xs uppercase cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
