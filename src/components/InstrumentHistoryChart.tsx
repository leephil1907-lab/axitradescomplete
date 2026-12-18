import { useEffect, useMemo, useState } from 'react';
import { marketInstrument, marketQuote } from '../lib/market';
import { marketHistoryLinePrice, parseMarketHistory, type MarketHistoryMode } from '../lib/marketHistory';
import { liveMarketFeed } from '../services/liveMarketFeed';
import type { MarketQuote } from '../types';

type LocalHistoryMode = MarketHistoryMode | 'feed-quote';

/**
 * A catalogue-owned chart for instruments without a verified TradingView ID.
 * It uses only the server quote history for the exact canonical instrument;
 * it never guesses an external symbol or substitutes another asset.
 */
export default function InstrumentHistoryChart({ symbol, height = 420, theme = 'dark' }: { symbol: string; height?: number | string; theme?: 'light' | 'dark' }) {
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const [serverPoints, setServerPoints] = useState<number[]>([]);
  const [serverMode, setServerMode] = useState<MarketHistoryMode>('empty');
  const instrument = marketInstrument(symbol);

  useEffect(() => liveMarketFeed.subscribe(setQuotes), []);

  useEffect(() => {
    let active = true;
    setServerPoints([]);
    setServerMode('empty');
    const exactSymbol = instrument?.symbol;
    if (!exactSymbol) return () => { active = false; };
    const loadHistory = async () => {
      try {
        const response = await fetch(`/api/markets/history?symbol=${encodeURIComponent(exactSymbol)}&timeframe=1H`);
        if (!response.ok) return;
        const parsed = parseMarketHistory(await response.json());
        if (active) {
          setServerPoints(parsed.points.map(marketHistoryLinePrice));
          setServerMode(parsed.mode);
        }
      } catch {
        // The live-feed observed-price history remains an honest fallback.
      }
    };
    void loadHistory();
    return () => { active = false; };
  }, [instrument?.symbol]);

  const quote = marketQuote(quotes, symbol);
  const usingServer = serverPoints.length > 0;
  const { points, liveQuoteAppended } = useMemo(() => {
    const history = usingServer ? [...serverPoints] : [...(quote?.history || [])];
    const shouldAppend = Boolean(quote && quote.price > 0 && history[history.length - 1] !== quote.price);
    if (shouldAppend) history.push(quote!.price);
    const validPoints = history.filter(value => Number.isFinite(value) && value > 0);
    return {
      points: validPoints,
      liveQuoteAppended: shouldAppend && validPoints[validPoints.length - 1] === quote?.price,
    };
  }, [quote, serverPoints, usingServer]);
  const historyMode: LocalHistoryMode = !points.length
    ? 'empty'
    : usingServer
    ? serverMode === 'ohlc' && liveQuoteAppended ? 'mixed' : serverMode
    : 'feed-quote';
  const historySource = usingServer ? 'server' : points.length ? 'feed' : 'unavailable';

  if (!instrument) {
    return <div className="grid h-full min-h-[360px] place-items-center p-6 text-center text-sm text-slate-400">Instrument not found. No chart was substituted.</div>;
  }

  const dark = theme === 'dark';
  const width = 900;
  const chartHeight = typeof height === 'number' ? Math.max(240, height - 70) : 350;
  const min = points.length ? Math.min(...points) : 0;
  const max = points.length ? Math.max(...points) : 1;
  const range = max - min || Math.max(Math.abs(max) * 0.01, 0.000001);
  const coordinates = points.map((value, index) => ({
    x: points.length === 1 ? width / 2 : 40 + (index / (points.length - 1)) * (width - 80),
    y: points.length === 1 ? 30 + (chartHeight - 100) / 2 : 30 + (1 - (value - min) / range) * (chartHeight - 100),
    value,
  }));
  const polyline = coordinates.map(point => `${point.x},${point.y}`).join(' ');
  const last = coordinates[coordinates.length - 1];
  const digits = instrument.pipSize >= 1 ? 2 : Math.min(8, Math.max(2, Math.ceil(-Math.log10(instrument.pipSize))));
  const format = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

  const modeNote = historyMode === 'quote-only'
    ? 'Quote-only history: observed prices are shown as a line; OHLC and volume are unavailable.'
    : historyMode === 'mixed'
    ? 'Mixed history: provider closes and observed quotes are shown as a line; no synthetic OHLC or volume is added.'
    : historyMode === 'feed-quote'
    ? 'Live-feed observed prices are shown as a line; OHLC and volume are unavailable.'
    : historyMode === 'ohlc'
    ? 'Provider candle close prices are shown as a line; OHLC candles and volume are not drawn.'
    : null;

  return (
    <div className={`relative h-full w-full ${dark ? 'bg-[#0E131B] text-white' : 'bg-white text-slate-900'}`} style={{ height }} data-chart-symbol={instrument.symbol} data-history-source={historySource} data-history-mode={historyMode}>
      <div className="flex items-center justify-between border-b border-slate-700/60 px-4 py-3 text-xs">
        <span className="font-bold">{instrument.displaySymbol} · price history</span>
        <span className={dark ? 'text-slate-400' : 'text-slate-500'}>
          {usingServer ? 'Exact-symbol server history' : points.length ? 'Live-feed observed prices' : 'Exact-symbol catalogue'}
        </span>
      </div>
      {modeNote && points.length > 0 && (
        <p className={`px-4 py-2 text-[11px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{modeNote}</p>
      )}
      {points.length ? (
        <svg viewBox={`0 0 ${width} ${chartHeight}`} className="h-[calc(100%-49px)] w-full" role="img" aria-label={`${instrument.displaySymbol} price history chart`}>
          <text x="40" y="20" fill={dark ? '#94A3B8' : '#64748B'} fontSize="14">{format(max)}</text>
          <text x="40" y={chartHeight - 12} fill={dark ? '#94A3B8' : '#64748B'} fontSize="14">{format(min)}</text>
          <line x1="40" x2={width - 40} y1={chartHeight - 45} y2={chartHeight - 45} stroke={dark ? '#334155' : '#CBD5E1'} />
          <polyline points={polyline} fill="none" stroke="#E3000F" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          {last && <circle cx={last.x} cy={last.y} r="5" fill="#E3000F" />}
          {last && <text x={Math.min(last.x + 10, width - 180)} y={Math.max(last.y - 12, 40)} fill={dark ? '#FFFFFF' : '#131315'} fontSize="16" fontWeight="700">{format(last.value)}</text>}
        </svg>
      ) : (
        <div className="grid h-[calc(100%-49px)] min-h-[240px] place-items-center p-6 text-center">
          <div>
            <p className="font-mono text-sm font-bold">{instrument.symbol}</p>
            <p className={`mt-2 text-sm ${dark ? 'text-slate-400' : 'text-slate-500'}`}>Waiting for a verified price history from {instrument.provider}.</p>
          </div>
        </div>
      )}
    </div>
  );
}
