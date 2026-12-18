import { useEffect, useMemo, useState } from 'react';
import { marketInstrument, marketQuote } from '../lib/market';
import { liveMarketFeed } from '../services/liveMarketFeed';
import type { MarketQuote } from '../types';

/**
 * A catalogue-owned chart for instruments without a verified TradingView ID.
 * It uses only the server quote history for the exact canonical instrument;
 * it never guesses an external symbol or substitutes another asset.
 */
export default function InstrumentHistoryChart({ symbol, height = 420, theme = 'dark' }: { symbol: string; height?: number | string; theme?: 'light' | 'dark' }) {
  const [quotes, setQuotes] = useState<Record<string, MarketQuote>>({});
  const instrument = marketInstrument(symbol);

  useEffect(() => liveMarketFeed.subscribe(setQuotes), []);

  const quote = marketQuote(quotes, symbol);
  const points = useMemo(() => {
    const history = [...(quote?.history || [])];
    if (quote && quote.price > 0 && history[history.length - 1] !== quote.price) history.push(quote.price);
    return history.filter(value => Number.isFinite(value) && value > 0);
  }, [quote]);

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
    y: 30 + (1 - (value - min) / range) * (chartHeight - 100),
    value,
  }));
  const polyline = coordinates.map(point => `${point.x},${point.y}`).join(' ');
  const last = coordinates[coordinates.length - 1];
  const digits = instrument.pipSize >= 1 ? 2 : Math.min(8, Math.max(2, Math.ceil(-Math.log10(instrument.pipSize))));
  const format = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

  return (
    <div className={`relative h-full w-full ${dark ? 'bg-[#0E131B] text-white' : 'bg-white text-slate-900'}`} style={{ height }} data-chart-symbol={instrument.symbol}>
      <div className="flex items-center justify-between border-b border-slate-700/60 px-4 py-3 text-xs">
        <span className="font-bold">{instrument.displaySymbol} · price history</span>
        <span className={dark ? 'text-slate-400' : 'text-slate-500'}>{instrument.provider} reference</span>
      </div>
      {points.length ? (
        <svg viewBox={`0 0 ${width} ${chartHeight}`} className="h-[calc(100%-49px)] w-full" role="img" aria-label={`${instrument.displaySymbol} live price history chart`}>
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
