import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Bar,
  Line,
  Area,
  ReferenceLine,
  Cell
} from 'recharts';
import {
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  BarChart2,
  Activity,
  TrendingUp,
  X,
  Pencil,
  Minus,
  Type,
  Trash2,
  Plus,
  Sliders,
  Layers,
  Sparkles,
  Check,
  Tag
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  marketHistoryLinePrice,
  parseMarketHistory,
  type MarketHistoryMode,
  type MarketHistoryPoint,
} from '../lib/marketHistory';
import { formatPrice, priceDigits } from '../lib/quoteDisplay';

export interface SupportResistanceLine {
  id: string;
  type: 'support' | 'resistance' | 'line';
  price: number;
  label: string;
  color: string;
  style: 'solid' | 'dashed';
}

export interface TextAnnotation {
  id: string;
  text: string;
  price: number;
  color: string;
}

interface RechartsCandlestickChartProps {
  symbol: string;
  currentPrice?: number;
  height?: number;
}

// Custom Candlestick Shape Renderer for Recharts
const CustomCandlestickShape = (props: any) => {
  const { x, y, width, payload, yAxis } = props;
  if (!payload || !yAxis || typeof yAxis.scale !== 'function') return null;

  const { open, close, high, low, isBullish } = payload;
  if (![open, close, high, low].every(value => Number.isFinite(value) && value > 0)) return null;
  const color = isBullish ? '#10b981' : '#f43f5e';

  const yHigh = yAxis.scale(high);
  const yLow = yAxis.scale(low);
  const yOpen = yAxis.scale(open);
  const yClose = yAxis.scale(close);

  const bodyY = Math.min(yOpen, yClose);
  const bodyHeight = Math.max(Math.abs(yOpen - yClose), 2);
  const candleWidth = Math.max(width * 0.65, 3);
  const midX = x + width / 2;

  return (
    <g className="recharts-candlestick-group">
      {/* High/Low Wick Line */}
      <line
        x1={midX}
        y1={yHigh}
        x2={midX}
        y2={yLow}
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      {/* Candle Body */}
      <rect
        x={midX - candleWidth / 2}
        y={bodyY}
        width={candleWidth}
        height={bodyHeight}
        fill={color}
        stroke={color}
        strokeWidth={1}
        rx={1.5}
      />
    </g>
  );
};

// Custom Tooltip for Recharts Candlestick
const CustomCandleTooltip = ({ active, payload, symbol }: any) => {
  const formatValue = (value?: number) => formatPrice(symbol, { price: value });
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    if (!data) return null;

    if (data.quoteOnly) {
      return (
        <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-3 rounded-2xl shadow-2xl font-mono text-xs text-white z-50 min-w-52 leading-relaxed">
          <div className="font-bold text-slate-400 text-[11px]">{data.tick}</div>
          <div className="mt-2 text-[10px] uppercase tracking-wider text-slate-400">Observed quote</div>
          <div className="mt-1 text-lg font-bold text-white">{formatValue(data.price)}</div>
          <div className="mt-2 text-[10px] text-slate-400">OHLC and volume unavailable · observed price only</div>
        </div>
      );
    }

    const isBull = data.isBullish;
    const colorClass = isBull ? 'text-emerald-400' : 'text-rose-400';
    const ohlcLabel = data.heikin ? 'Heikin-Ashi derived OHLC' : 'Provider OHLC';

    return (
      <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700/80 p-3 rounded-2xl shadow-2xl font-mono text-xs text-white z-50 min-w-52 leading-relaxed">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
          <span className="font-bold text-slate-400 text-[11px]">{data.tick}</span>
          <span className={`text-[10px] font-black px-2 py-0.5 rounded border uppercase tracking-wider ${isBull ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border-rose-500/30'}`}>
            {isBull ? '▲ BULLISH' : '▼ BEARISH'}
          </span>
        </div>

        <div className="mb-2 text-[10px] uppercase tracking-wider text-slate-400">{ohlcLabel}</div>
        <div className="grid grid-cols-2 gap-2 text-[11px] mb-2">
          <div>
            <span className="text-slate-500 text-[9px] uppercase font-black block">Open</span>
            <span className="font-bold text-slate-200">{formatValue(data.open)}</span>
          </div>
          <div>
            <span className="text-slate-500 text-[9px] uppercase font-black block">Close</span>
            <span className={`font-bold ${colorClass}`}>{formatValue(data.close)}</span>
          </div>
          <div>
            <span className="text-slate-500 text-[9px] uppercase font-black block">High</span>
            <span className="font-bold text-emerald-400">{formatValue(data.high)}</span>
          </div>
          <div>
            <span className="text-slate-500 text-[9px] uppercase font-black block">Low</span>
            <span className="font-bold text-rose-400">{formatValue(data.low)}</span>
          </div>
        </div>

        {data.volume !== undefined && (
          <div className="border-t border-slate-800 pt-1.5 flex items-center justify-between text-[10px]">
            <span className="text-slate-400 font-bold">Vol:</span>
            <span className="font-mono text-slate-200 font-bold">{data.volume?.toLocaleString()}</span>
          </div>
        )}

        {data.sma20 !== undefined && (
          <div className="mt-1 flex items-center justify-between text-[10px]">
            <span className="text-amber-400 font-bold">SMA (20):</span>
            <span className="font-mono text-amber-300 font-bold">{formatValue(data.sma20)}</span>
          </div>
        )}

        {data.ema20 !== undefined && (
          <div className="mt-1 flex items-center justify-between text-[10px]">
            <span className="text-cyan-400 font-bold">EMA (20):</span>
            <span className="font-mono text-cyan-300 font-bold">{formatValue(data.ema20)}</span>
          </div>
        )}
      </div>
    );
  }
  return null;
};

export default function RechartsCandlestickChart({
  symbol,
  currentPrice,
  height = 240
}: RechartsCandlestickChartProps) {
  const [timeframe, setTimeframe] = useState<'1M' | '5M' | '15M' | '1H' | '4H' | '1D'>('5M');
  const [chartType, setChartType] = useState<'candles' | 'area' | 'heikin'>('candles');
  const [historyMode, setHistoryMode] = useState<MarketHistoryMode>('empty');
  // Only complete provider OHLC rows can use candle or Heikin-Ashi modes.
  // Quote-only and mixed responses always remain an observed-price line.
  const displayChartType = historyMode === 'ohlc' ? chartType : 'area';
  const formatValue = (value?: number) => formatPrice(symbol, { price: value });
  const roundPrice = (value: number) => Number(value.toFixed(priceDigits(symbol, value)));
  const [showSma, setShowSma] = useState(true);
  const [showEma, setShowEma] = useState(false);
  const [showVolume, setShowVolume] = useState(true);
  const [visibleCount, setVisibleCount] = useState<number>(30);
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Drawing Tools State
  const [activeTool, setActiveTool] = useState<'none' | 'support' | 'resistance' | 'line' | 'text'>('none');
  const [isManageDrawingsOpen, setIsManageDrawingsOpen] = useState(false);
  const [isTextModalOpen, setIsTextModalOpen] = useState(false);
  const [pendingAnnotationPrice, setPendingAnnotationPrice] = useState<number>(0);
  const [customText, setCustomText] = useState('Key Reaction Zone');
  const [customTextColor, setCustomTextColor] = useState('#f59e0b');

  const chartContainerRef = useRef<HTMLDivElement>(null);

  // Load / Save Drawings Persistence
  const [drawingLines, setDrawingLines] = useState<SupportResistanceLine[]>(() => {
    try {
      const saved = localStorage.getItem(`axi_chart_lines_${symbol}`);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [textAnnotations, setTextAnnotations] = useState<TextAnnotation[]>(() => {
    try {
      const saved = localStorage.getItem(`axi_chart_texts_${symbol}`);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(`axi_chart_lines_${symbol}`, JSON.stringify(drawingLines));
    } catch (e) {
      console.error(e);
    }
  }, [drawingLines, symbol]);

  useEffect(() => {
    try {
      localStorage.setItem(`axi_chart_texts_${symbol}`, JSON.stringify(textAnnotations));
    } catch (e) {
      console.error(e);
    }
  }, [textAnnotations, symbol]);

  const [fetchedHistory, setFetchedHistory] = useState<MarketHistoryPoint[]>([]);

  // Fetch only the exact instrument's server history. The parser preserves the
  // provider/observed-quote distinction and clears stale rows on every request.
  useEffect(() => {
    let isMounted = true;
    setFetchedHistory([]);
    setHistoryMode('empty');
    const fetchHistoryData = async () => {
      try {
        const res = await fetch(`/api/markets/history?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}`);
        if (!res.ok) return;
        const parsed = parseMarketHistory(await res.json());
        if (isMounted) {
          setFetchedHistory(parsed.points);
          setHistoryMode(parsed.mode);
        }
      } catch (err) {
        console.error('Failed to fetch real market history:', err);
      }
    };

    void fetchHistoryData();
    return () => { isMounted = false; };
  }, [symbol, timeframe]);

  // Process data for Recharts
  const formattedData = useMemo(() => {
    if (!fetchedHistory.length) return [];
    // A live quote is never written into a historical provider candle. The
    // line view uses only the observed price or the provider's actual close.
    let rawList: MarketHistoryPoint[] = fetchedHistory.map(point => ({
      ...point,
      volume: historyMode === 'ohlc' ? point.volume : undefined,
    }));
    const isHeikin = historyMode === 'ohlc' && displayChartType === 'heikin';

    // Apply Heikin-Ashi only to complete provider OHLC rows, and only when the
    // user explicitly selected that derived view.
    if (isHeikin) {
      let prevHaOpen = rawList[0]?.open || 1;
      let prevHaClose = rawList[0]?.close || 1;

      rawList = rawList.map((item) => {
        const o = Number(item.open);
        const h = Number(item.high);
        const l = Number(item.low);
        const c = Number(item.close);

        const haClose = (o + h + l + c) / 4;
        const haOpen = (prevHaOpen + prevHaClose) / 2;
        const haHigh = Math.max(h, haOpen, haClose);
        const haLow = Math.min(l, haOpen, haClose);

        prevHaOpen = haOpen;
        prevHaClose = haClose;

        return {
          ...item,
          open: roundPrice(haOpen),
          high: roundPrice(haHigh),
          low: roundPrice(haLow),
          close: roundPrice(haClose)
        };
      });
    }

    const linePrices = rawList.map(marketHistoryLinePrice);
    let prevEma = linePrices[0] || 0;
    const kEma = 2 / (20 + 1);

    const processed = rawList.map((item, idx) => {
      const date = new Date(item.time * 1000);
      const tickLabel = timeframe === '1D'
        ? date.toLocaleDateString([], { month: 'short', day: 'numeric' })
        : timeframe === '4H' || timeframe === '1H'
        ? `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const linePrice = linePrices[idx];
      const open = item.quoteOnly ? undefined : item.open;
      const high = item.quoteOnly ? undefined : item.high;
      const low = item.quoteOnly ? undefined : item.low;
      const close = item.quoteOnly ? undefined : item.close;
      const isBullish = open !== undefined && close !== undefined ? close >= open : undefined;

      // SMA/EMA are derived only from the prices actually shown. A true 20-point
      // window is used; no value is invented for an unavailable observation.
      let sma20: number | undefined = undefined;
      if (idx >= 19) {
        const slice = linePrices.slice(idx - 19, idx + 1);
        sma20 = roundPrice(slice.reduce((sum, value) => sum + value, 0) / slice.length);
      }
      const ema20 = roundPrice(linePrice * kEma + prevEma * (1 - kEma));
      prevEma = ema20;

      return {
        tick: tickLabel,
        timestamp: item.time,
        linePrice,
        open,
        high,
        low,
        close,
        price: item.quoteOnly ? item.price : undefined,
        range: !item.quoteOnly && low !== undefined && high !== undefined ? [low, high] as [number, number] : undefined,
        // Volume is provider data only and is hidden outside complete OHLC mode.
        volume: historyMode === 'ohlc' ? item.volume : undefined,
        quoteOnly: item.quoteOnly,
        heikin: isHeikin,
        isBullish,
        sma20,
        ema20
      };
    });

    return processed.slice(-visibleCount);
  }, [fetchedHistory, historyMode, displayChartType, visibleCount, timeframe, symbol]);

  // Calculate the domain from values that actually exist. Price-line modes use
  // observed prices/closes; candle modes use provider highs and lows.
  const { yMin, yMax } = useMemo(() => {
    if (!formattedData.length) return { yMin: 0, yMax: 100 };
    const values = formattedData.flatMap(point => historyMode === 'ohlc' && displayChartType !== 'area'
      ? [point.low, point.high].filter((value): value is number => value !== undefined)
      : [point.linePrice]);
    if (!values.length) return { yMin: 0, yMax: 100 };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padding = (max - min) * 0.08 || Math.max(Math.abs(max) * 0.001, 0.000001);
    return {
      yMin: Number(Math.max(0, min - padding).toPrecision(8)),
      yMax: Number((max + padding).toPrecision(8))
    };
  }, [formattedData, historyMode, displayChartType]);

  const latestPoint = formattedData[formattedData.length - 1];
  const latestPrice = latestPoint?.linePrice;
  const hasVolume = formattedData.some(point => point.volume !== undefined);
  const canDraw = formattedData.length > 0 && latestPrice !== undefined && latestPrice > 0 && yMax > yMin;
  const observedQuotePrice = Number.isFinite(Number(currentPrice)) && Number(currentPrice) > 0
    ? Number(currentPrice)
    : undefined;

  // Click Canvas handler to draw at clicked price
  const handleChartCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === 'none' || !chartContainerRef.current || !canDraw) return;

    const rect = chartContainerRef.current.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const padding = 15;
    const availableHeight = rect.height - padding * 2;
    if (availableHeight <= 0) return;

    const ratio = Math.max(0, Math.min(1, (clickY - padding) / availableHeight));
    const calculatedPrice = yMax - ratio * (yMax - yMin);
    const formattedPrice = roundPrice(calculatedPrice);

    if (activeTool === 'support') {
      const newLine: SupportResistanceLine = {
        id: `line-${Date.now()}`,
        type: 'support',
        price: formattedPrice,
        label: 'Support Level',
        color: '#10b981',
        style: 'dashed'
      };
      setDrawingLines(prev => [...prev, newLine]);
      setActiveTool('none');
    } else if (activeTool === 'resistance') {
      const newLine: SupportResistanceLine = {
        id: `line-${Date.now()}`,
        type: 'resistance',
        price: formattedPrice,
        label: 'Resistance Level',
        color: '#f43f5e',
        style: 'dashed'
      };
      setDrawingLines(prev => [...prev, newLine]);
      setActiveTool('none');
    } else if (activeTool === 'line') {
      const newLine: SupportResistanceLine = {
        id: `line-${Date.now()}`,
        type: 'line',
        price: formattedPrice,
        label: 'Price Level',
        color: '#3b82f6',
        style: 'solid'
      };
      setDrawingLines(prev => [...prev, newLine]);
      setActiveTool('none');
    } else if (activeTool === 'text') {
      setPendingAnnotationPrice(formattedPrice);
      setIsTextModalOpen(true);
      setActiveTool('none');
    }
  };

  // Explicitly derived visible-range levels, not claims about market structure.
  const handleAutoDetectSR = () => {
    if (!canDraw) return;
    const range = yMax - yMin;
    const autoSupp = roundPrice(yMin + range * 0.15);
    const autoRes = roundPrice(yMax - range * 0.15);

    const suppLine: SupportResistanceLine = {
      id: `line-${Date.now()}-supp`,
      type: 'support',
      price: autoSupp,
      label: 'Lower range level (15%)',
      color: '#10b981',
      style: 'dashed'
    };

    const resLine: SupportResistanceLine = {
      id: `line-${Date.now()}-res`,
      type: 'resistance',
      price: autoRes,
      label: 'Upper range level (85%)',
      color: '#f43f5e',
      style: 'dashed'
    };

    setDrawingLines(prev => [...prev.filter(l => !l.label.startsWith('Auto ') && !l.label.startsWith('Lower range level') && !l.label.startsWith('Upper range level')), suppLine, resLine]);
  };

  // Confirm Text Annotation
  const handleAddTextAnnotation = () => {
    if (!customText.trim() || !canDraw) return;
    const newText: TextAnnotation = {
      id: `text-${Date.now()}`,
      text: customText.trim(),
      price: pendingAnnotationPrice || latestPrice || yMin,
      color: customTextColor
    };
    setTextAnnotations(prev => [...prev, newText]);
    setIsTextModalOpen(false);
    setCustomText('Key Reaction Zone');
  };

  const renderChartBody = (chartHeight: number) => (
    <div className="w-full flex flex-col gap-2">
      {/* Top Interactive Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 p-2.5 rounded-xl border border-slate-800 text-xs">
        {/* Left: Timeframe Selector */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          {(['1M', '5M', '15M', '1H', '4H', '1D'] as const).map(tf => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 rounded text-[10px] font-black uppercase transition cursor-pointer ${timeframe === tf ? 'bg-brand-red text-white shadow-xs' : 'text-slate-400 hover:text-white'}`}
            >
              {tf}
            </button>
          ))}
        </div>

        {/* Center: Chart Type Toggles */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <button
            type="button"
            disabled={historyMode !== 'ohlc'}
            onClick={() => setChartType('candles')}
            className={`px-2.5 py-1 rounded text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${displayChartType === 'candles' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'}`}
            title={historyMode === 'ohlc' ? 'Classic OHLC Candlestick Chart' : 'OHLC candles unavailable for this history'}
          >
            <BarChart2 className="w-3 h-3" /> Candles
          </button>
          <button
            type="button"
            disabled={historyMode !== 'ohlc'}
            onClick={() => setChartType('heikin')}
            className={`px-2.5 py-1 rounded text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${displayChartType === 'heikin' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'}`}
            title={historyMode === 'ohlc' ? 'Heikin-Ashi Smoothed Trend Candles (derived)' : 'OHLC candles unavailable for this history'}
          >
            <Activity className="w-3 h-3" /> Heikin-Ashi
          </button>
          <button
            type="button"
            onClick={() => setChartType('area')}
            className={`px-2.5 py-1 rounded text-[10px] font-black uppercase tracking-wider transition flex items-center gap-1 cursor-pointer ${displayChartType === 'area' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'}`}
            title="Gradient Area Line Chart"
          >
            <TrendingUp className="w-3 h-3" /> Area
          </button>
        </div>

        {/* Right: Technical Indicators & Zoom */}
        <div className="flex items-center gap-2">
          {/* Indicators Toggle */}
          <div className="flex items-center gap-1 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setShowSma(!showSma)}
              className={`px-2 py-1 rounded border transition cursor-pointer ${showSma ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
            >
              SMA(20)
            </button>
            <button
              type="button"
              onClick={() => setShowEma(!showEma)}
              className={`px-2 py-1 rounded border transition cursor-pointer ${showEma ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
            >
              EMA(20)
            </button>
            <button
              type="button"
              disabled={historyMode !== 'ohlc' || !hasVolume}
              onClick={() => setShowVolume(!showVolume)}
              className={`px-2 py-1 rounded border transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${showVolume ? 'bg-purple-500/20 text-purple-300 border-purple-500/40' : 'bg-slate-950 text-slate-500 border-slate-800'}`}
              title={historyMode === 'ohlc' && hasVolume ? 'Provider volume' : 'Volume unavailable'}
            >
              Vol
            </button>
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-0.5 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              onClick={() => setVisibleCount(prev => Math.max(12, prev - 6))}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded transition cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVisibleCount(prev => Math.min(60, prev + 6))}
              className="p-1 hover:bg-slate-800 text-slate-400 hover:text-white rounded transition cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsFullScreen(!isFullScreen)}
              className="p-1 hover:bg-slate-800 text-brand-yellow hover:text-white rounded transition cursor-pointer ml-1"
              title={isFullScreen ? "Exit Terminal Mode" : "Expand Broker Trading Terminal"}
            >
              {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
      {historyMode === 'quote-only' && (
        <p role="note" className="px-2 text-[10px] font-semibold text-slate-400">
          Quote-only history: showing observed prices as a line; OHLC and volume are unavailable.
        </p>
      )}
      {historyMode === 'mixed' && (
        <p role="note" className="px-2 text-[10px] font-semibold text-slate-400">
          Mixed history: provider closes and observed quotes are shown as a price line; no synthetic OHLC or volume is added.
        </p>
      )}

      {/* DRAWING TOOLS OVERLAY BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 px-3 py-2 rounded-xl border border-slate-800 text-xs">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-[11px] font-black text-amber-400 uppercase tracking-wider">
            <Pencil className="w-3.5 h-3.5" />
            <span>Drawings:</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {/* Support Tool */}
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => setActiveTool(activeTool === 'support' ? 'none' : 'support')}
              className={`px-2.5 py-1 rounded-lg font-extrabold text-[10px] flex items-center gap-1 transition cursor-pointer ${
                activeTool === 'support'
                  ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-300'
                  : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30'
              }`}
              title="Click chart canvas to place Horizontal Support line"
            >
              <Minus className="w-3 h-3" /> + Support
            </button>

            {/* Resistance Tool */}
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => setActiveTool(activeTool === 'resistance' ? 'none' : 'resistance')}
              className={`px-2.5 py-1 rounded-lg font-extrabold text-[10px] flex items-center gap-1 transition cursor-pointer ${
                activeTool === 'resistance'
                  ? 'bg-rose-500 text-white ring-2 ring-rose-300'
                  : 'bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/30'
              }`}
              title="Click chart canvas to place Horizontal Resistance line"
            >
              <Minus className="w-3 h-3" /> + Resistance
            </button>

            {/* Custom Line Tool */}
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => setActiveTool(activeTool === 'line' ? 'none' : 'line')}
              className={`px-2.5 py-1 rounded-lg font-extrabold text-[10px] flex items-center gap-1 transition cursor-pointer ${
                activeTool === 'line'
                  ? 'bg-blue-500 text-white ring-2 ring-blue-300'
                  : 'bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 border border-blue-500/30'
              }`}
              title="Click chart canvas to place Custom Price Line"
            >
              <Minus className="w-3 h-3" /> + Line
            </button>

            {/* Text Note Tool */}
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => {
                setPendingAnnotationPrice(latestPrice || yMin);
                setIsTextModalOpen(true);
              }}
              className="px-2.5 py-1 rounded-lg font-extrabold text-[10px] flex items-center gap-1 transition cursor-pointer bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/30"
              title="Add text annotation at specific price level"
            >
              <Type className="w-3 h-3" /> + Text Note
            </button>

            {/* Auto Detect S/R */}
            <button
              type="button"
              disabled={!canDraw}
              onClick={handleAutoDetectSR}
              className="px-2.5 py-1 rounded-lg font-extrabold text-[10px] flex items-center gap-1 transition cursor-pointer bg-purple-500/10 text-purple-300 hover:bg-purple-500/20 border border-purple-500/30"
              title="Place derived levels at 15% and 85% of the visible price range; these are not market support/resistance claims"
            >
              <Sparkles className="w-3 h-3" /> Auto range levels
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Manage Drawings Button */}
          <button
            type="button"
            onClick={() => setIsManageDrawingsOpen(true)}
            className="px-2.5 py-1 rounded-lg font-bold text-[10px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 transition cursor-pointer"
          >
            <Layers className="w-3 h-3 text-amber-400" />
            <span>Manage ({drawingLines.length + textAnnotations.length})</span>
          </button>

          {(drawingLines.length > 0 || textAnnotations.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setDrawingLines([]);
                setTextAnnotations([]);
              }}
              className="p-1 rounded-lg text-slate-500 hover:text-rose-400 transition cursor-pointer"
              title="Clear all drawings"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Active Tool Banner Notification */}
      {activeTool !== 'none' && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-between animate-pulse">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
            <span>
              <strong>{activeTool.toUpperCase()} TOOL ACTIVE:</strong> Click anywhere on the chart canvas below to place drawing.
            </span>
          </div>
          <button
            onClick={() => setActiveTool('none')}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Only actual provider OHLC or observed prices appear in this summary. */}
      <div data-testid="market-history-summary" data-history-mode={historyMode} className="flex items-center justify-between px-3 py-1.5 bg-slate-950/80 rounded-lg border border-slate-800/80 font-mono text-[11px]">
        <div className="flex items-center gap-3">
          <span className="text-slate-400 font-bold uppercase text-[10px]">{symbol} {timeframe}:</span>
          {!latestPoint ? (
            <span className="text-slate-500">No verified history</span>
          ) : historyMode === 'ohlc' ? (
            <>
              <span className="text-slate-400">O: <strong className="text-white">{formatValue(latestPoint.open)}</strong></span>
              <span className="text-slate-400">H: <strong className="text-emerald-400">{formatValue(latestPoint.high)}</strong></span>
              <span className="text-slate-400">L: <strong className="text-rose-400">{formatValue(latestPoint.low)}</strong></span>
              <span className="text-slate-400">C: <strong className={latestPoint.isBullish ? 'text-emerald-400' : 'text-rose-400'}>{formatValue(latestPoint.close)}</strong></span>
            </>
          ) : (
            <span className="text-slate-400">{latestPoint.quoteOnly ? 'Observed price' : 'Latest plotted price'}: <strong className="text-white">{formatValue(latestPrice)}</strong></span>
          )}
        </div>
        <div className={`flex items-center gap-1 text-[10px] font-bold ${historyMode === 'ohlc' ? 'text-emerald-400' : 'text-slate-400'}`}>
          <span className={`w-2 h-2 rounded-full ${historyMode === 'ohlc' ? 'bg-emerald-500' : 'bg-slate-500'}`}></span>
          {!latestPoint ? 'HISTORY UNAVAILABLE'
            : historyMode === 'quote-only' ? 'QUOTE-ONLY PRICE HISTORY'
            : historyMode === 'mixed' ? 'MIXED PRICE HISTORY'
            : displayChartType === 'heikin' ? 'HEIKIN-ASHI · DERIVED'
            : displayChartType === 'area' ? 'PROVIDER CLOSE PRICES' : 'PROVIDER OHLC'}
        </div>
      </div>

      {/* Main Recharts Container with Click Canvas Handler */}
      <div
        ref={chartContainerRef}
        onClick={handleChartCanvasClick}
        className={`w-full bg-slate-950 rounded-xl p-2 border border-slate-800 shadow-inner select-none relative overflow-hidden ${
          activeTool !== 'none' ? 'cursor-crosshair ring-2 ring-amber-500/50' : ''
        }`}
      >
        {formattedData.length === 0 ? (
          <div style={{ height: chartHeight }} className="flex flex-col items-center justify-center text-center p-6 space-y-2">
            <Activity className="w-8 h-8 text-slate-600 animate-pulse" />
            <p className="text-sm font-bold text-slate-400">Awaiting verified price history</p>
            <p className="text-xs text-slate-600 max-w-sm">
              No OHLC or quote values are estimated for <span className="font-mono text-brand-yellow">{symbol}</span> ({timeframe}). Unavailable data remains unavailable.
            </p>
          </div>
        ) : (
        <ResponsiveContainer width="100%" height={chartHeight}>
          <ComposedChart data={formattedData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />

            <XAxis
              dataKey="tick"
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
              axisLine={{ stroke: '#1e293b' }}
            />

            <YAxis
              domain={[yMin, yMax]}
              stroke="#64748b"
              fontSize={10}
              tickLine={false}
              orientation="right"
              axisLine={{ stroke: '#1e293b' }}
              tickFormatter={(val) => formatValue(val)}
            />

            <Tooltip content={<CustomCandleTooltip symbol={symbol} />} />

            {/* Volume sub-bars */}
            {showVolume && historyMode === 'ohlc' && hasVolume && (
              <Bar dataKey="volume" yAxisId="volAxis" opacity={0.35} radius={[2, 2, 0, 0]}>
                {formattedData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.isBullish ? '#10b981' : '#f43f5e'} />
                ))}
              </Bar>
            )}

            {/* Volume Axis hidden; quote-only history has no volume axis. */}
            {historyMode === 'ohlc' && hasVolume && <YAxis yAxisId="volAxis" hide domain={[0, 'dataMax * 3']} />}

            {/* Render Area line if Area mode is enabled */}
            {displayChartType === 'area' && (
              <Area
                type="monotone"
                dataKey="linePrice"
                stroke="#10b981"
                strokeWidth={2}
                fill="url(#areaGradient)"
              />
            )}

            {/* Render Candlesticks if Candles or Heikin-Ashi mode is enabled */}
            {(displayChartType === 'candles' || displayChartType === 'heikin') && (
              <Bar
                dataKey="range"
                shape={<CustomCandlestickShape />}
                isAnimationActive={false}
              />
            )}

            {/* SMA 20 Overlay Line */}
            {showSma && (
              <Line
                type="monotone"
                dataKey="sma20"
                stroke="#f59e0b"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            )}

            {/* EMA 50 Overlay Line */}
            {showEma && (
              <Line
                type="monotone"
                dataKey="ema20"
                stroke="#06b6d4"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            )}

            {/* Historical reference and a separate, honestly labelled quote. */}
            {latestPrice !== undefined && (
              <ReferenceLine
                y={latestPrice}
                stroke={latestPoint?.isBullish === false ? '#f43f5e' : '#10b981'}
                strokeDasharray="3 3"
                strokeWidth={1.5}
              />
            )}
            {observedQuotePrice !== undefined && observedQuotePrice !== latestPrice && (
              <ReferenceLine
                y={observedQuotePrice}
                stroke="#f59e0b"
                strokeDasharray="6 3"
                strokeWidth={1.5}
                label={{ value: `Latest available quote: ${formatValue(observedQuotePrice)}`, fill: '#f59e0b', fontSize: 10 }}
              />
            )}

            {/* DRAWING TOOL OVERLAYS: Horizontal Support & Resistance Lines */}
            {drawingLines.map(line => (
              <ReferenceLine
                key={line.id}
                y={line.price}
                stroke={line.color}
                strokeDasharray={line.style === 'dashed' ? '5 5' : undefined}
                strokeWidth={2}
                label={{
                  value: `${line.label.toUpperCase()}: ${formatValue(line.price)}`,
                  fill: line.color,
                  position: line.type === 'resistance' ? 'insideTopLeft' : 'insideBottomLeft',
                  fontSize: 10,
                  fontWeight: 800,
                  fontFamily: 'Axi Saans, sans-serif'
                }}
              />
            ))}

            {/* DRAWING TOOL OVERLAYS: Simple Text Annotations */}
            {textAnnotations.map(ann => (
              <ReferenceLine
                key={ann.id}
                y={ann.price}
                stroke={ann.color}
                strokeDasharray="2 2"
                strokeWidth={1.5}
                opacity={0.8}
                label={{
                  value: `📌 ${ann.text}`,
                  fill: '#ffffff',
                  position: 'insideRight',
                  fontSize: 11,
                  fontWeight: 700
                }}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
        )}
      </div>
    </div>
  );

  return (
    <>
      {renderChartBody(height)}

      {/* Add Text Annotation Modal */}
      <AnimatePresence>
        {isTextModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-2xl p-5 text-white space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Type className="w-5 h-5 text-amber-400" />
                  <h3 className="font-extrabold text-sm">Add Text Annotation</h3>
                </div>
                <button onClick={() => setIsTextModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Annotation Text</label>
                  <input
                    type="text"
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="e.g., Key Order Block / Liquidity Grab"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-amber-500 font-semibold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Price Level</label>
                  <input
                    type="number"
                    step="any"
                    value={pendingAnnotationPrice}
                    onChange={(e) => setPendingAnnotationPrice(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-mono focus:outline-none focus:border-amber-500 font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Badge Color</label>
                  <div className="flex items-center gap-2">
                    {['#f59e0b', '#10b981', '#f43f5e', '#3b82f6', '#a855f7'].map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setCustomTextColor(c)}
                        className={`w-7 h-7 rounded-full transition border-2 ${customTextColor === c ? 'border-white scale-110 shadow-md' : 'border-transparent opacity-80'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddTextAnnotation}
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black py-2.5 rounded-xl transition text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <Plus className="w-4 h-4" /> Save Annotation
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Manage Drawings Drawer/Modal */}
      <AnimatePresence>
        {isManageDrawingsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl p-6 text-white space-y-4 shadow-2xl max-h-[85vh] flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-amber-400" />
                  <div>
                    <h3 className="font-extrabold text-base">Manage Chart Overlay Drawings</h3>
                    <p className="text-xs text-slate-400">{symbol} Support/Resistance & Text Annotations</p>
                  </div>
                </div>
                <button onClick={() => setIsManageDrawingsOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {/* Horizontal Lines List */}
                <div>
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Minus className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Horizontal Support & Resistance Lines ({drawingLines.length})</span>
                  </h4>

                  {drawingLines.length === 0 ? (
                    <div className="text-xs text-slate-500 italic bg-slate-950/60 p-3 rounded-xl">No horizontal lines drawn yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {drawingLines.map(line => (
                        <div key={line.id} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: line.color }} />
                            <input
                              type="text"
                              value={line.label}
                              onChange={(e) => {
                                const newLabel = e.target.value;
                                setDrawingLines(prev => prev.map(l => l.id === line.id ? { ...l, label: newLabel } : l));
                              }}
                              className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs font-bold text-white focus:outline-none"
                            />
                            <input
                              type="number"
                              step="any"
                              value={line.price}
                              onChange={(e) => {
                                const newP = parseFloat(e.target.value) || 0;
                                setDrawingLines(prev => prev.map(l => l.id === line.id ? { ...l, price: newP } : l));
                              }}
                              className="w-28 bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs font-mono font-bold text-emerald-400 focus:outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => setDrawingLines(prev => prev.filter(l => l.id !== line.id))}
                            className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Text Annotations List */}
                <div className="pt-2">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-amber-400" />
                    <span>Text Annotations ({textAnnotations.length})</span>
                  </h4>

                  {textAnnotations.length === 0 ? (
                    <div className="text-xs text-slate-500 italic bg-slate-950/60 p-3 rounded-xl">No text annotations added yet.</div>
                  ) : (
                    <div className="space-y-2">
                      {textAnnotations.map(ann => (
                        <div key={ann.id} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 flex-1">
                            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: ann.color }} />
                            <input
                              type="text"
                              value={ann.text}
                              onChange={(e) => {
                                const newTxt = e.target.value;
                                setTextAnnotations(prev => prev.map(a => a.id === ann.id ? { ...a, text: newTxt } : a));
                              }}
                              className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs font-bold text-white flex-1 focus:outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() => setTextAnnotations(prev => prev.filter(a => a.id !== ann.id))}
                            className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => {
                    setDrawingLines([]);
                    setTextAnnotations([]);
                  }}
                  className="text-xs font-bold text-rose-400 hover:text-rose-300 transition cursor-pointer"
                >
                  Delete All Drawings
                </button>

                <button
                  type="button"
                  onClick={() => setIsManageDrawingsOpen(false)}
                  className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition cursor-pointer"
                >
                  Close Manager
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Professional Full-Screen Trading Desk Modal */}
      <AnimatePresence>
        {isFullScreen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md animate-fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-6xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl flex flex-col gap-4 text-white overflow-hidden max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-brand-red/10 border border-brand-red/20 text-brand-red flex items-center justify-center">
                    <BarChart2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      {symbol} Market History
                      <span className="text-xs text-brand-yellow font-mono font-bold bg-brand-yellow/10 border border-brand-yellow/20 px-2 py-0.5 rounded-md">
                        Recharts price history
                      </span>
                    </h2>
                    <p className="text-xs text-slate-400 font-semibold">
                      {historyMode === 'ohlc' ? 'Provider OHLC and explicitly derived chart studies' : 'Observed price history; unavailable OHLC and volume are not estimated'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsFullScreen(false)}
                  className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Chart Content */}
              <div className="flex-1 overflow-y-auto pr-1">
                {renderChartBody(420)}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
