import React, { useState } from 'react';
import { Maximize2, Minimize2, BarChart2, RefreshCw } from 'lucide-react';
import { marketInstrument } from '../lib/market';
import InstrumentHistoryChart from './InstrumentHistoryChart';

interface TradingViewWidgetProps {
  symbol: string;
  theme?: 'light' | 'dark';
  height?: number | string;
  autosize?: boolean;
  interval?: '60' | '240' | 'D' | 'W';
}

// Map the broker's canonical instrument to an explicit TradingView feed.
// No substring fallback: an unknown symbol must not become a plausible-looking
// but unrelated FX chart.
const INDEX_CHART_SYMBOLS: Record<string, string> = {
  US30: 'DJ:DJI',
  US500: 'SP:SPX',
  NAS100: 'NASDAQ:NDX',
  UK100: 'FTSE:UKX',
  GER40: 'XETR:DAX',
};
const COMMODITY_CHART_SYMBOLS: Record<string, string> = {
  XAUUSD: 'FX_IDC:XAUUSD',
  XAGUSD: 'FX_IDC:XAGUSD',
  XAUEUR: 'FOREXCOM:XAUEUR',
  XAUAUD: 'FX_IDC:XAUAUD',
  USOUSD: 'NYMEX:CL1!',
  BRENTUSD: 'NYMEX:BZ1!',
  NATGAS: 'NYMEX:NG1!',
};
const CRYPTO_CHART_SYMBOLS: Record<string, string> = {
  BTCUSD: 'BITSTAMP:BTCUSD',
  POLUSD: 'COINBASE:POLUSD',
  ARBUSD: 'COINBASE:ARBUSD',
  RENDERUSD: 'CRYPTO:RENDERUSD',
};
const FOREX_CHART_SYMBOLS: Record<string, string> = Object.fromEntries(
  [
    'EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF',
    'NZDUSD', 'EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'AUDNZD',
    'EURAUD', 'EURCAD', 'GBPAUD', 'CADJPY', 'CHFJPY', 'NZDJPY',
  ].map(symbol => [symbol, `FX_IDC:${symbol}`]),
);

export function getTradingViewSymbol(symbol: string): string {
  const instrument = marketInstrument(symbol);
  if (!instrument) return '';
  const canonical = instrument.symbol;
  if (instrument.assetClass === 'Indices') return INDEX_CHART_SYMBOLS[canonical] || '';
  if (instrument.assetClass === 'Commodities') return COMMODITY_CHART_SYMBOLS[canonical] || '';
  if (instrument.assetClass === 'Forex') return FOREX_CHART_SYMBOLS[canonical] || '';
  if (instrument.assetClass === 'Crypto') return CRYPTO_CHART_SYMBOLS[canonical] || '';
  if (instrument.assetClass === 'Shares') {
    const exchange = instrument.exchange === 'NYSE' ? 'NYSE' : 'NASDAQ';
    return `${exchange}:${canonical}`;
  }
  return '';
}

export default function TradingViewWidget({
  symbol = 'EURUSD',
  theme = 'dark',
  height = 420,
  interval = 'D'
}: TradingViewWidgetProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [chartTheme, setChartTheme] = useState<'light' | 'dark'>(theme);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  const tvSymbol = getTradingViewSymbol(symbol);

  // Safe direct iframe embed URL (does not require cross-origin script injection into host DOM)
  const embedConfig = {
    autosize: true,
    symbol: tvSymbol,
    interval,
    timezone: 'Etc/UTC',
    theme: chartTheme,
    style: '1',
    locale: 'en',
    enable_publishing: false,
    allow_symbol_change: true,
    calendar: false,
    support_host: 'https://www.tradingview.com',
    hide_side_toolbar: false,
    save_image: true,
    studies: ['STD;SMA', 'STD;RSI']
  };

  const iframeSrc = `https://s.tradingview.com/widgetembed/?frameElementId=tradingview_widget&symbol=${encodeURIComponent(tvSymbol)}&interval=${interval}&symboledit=1&saveimage=1&toolbarbg=${chartTheme === 'dark' ? '131722' : 'f1f3f6'}&theme=${chartTheme}&style=1&timezone=Etc%2FUTC&locale=en&utm_source=tradingview.com#${encodeURIComponent(JSON.stringify(embedConfig))}`;

  return (
    <div className={`relative w-full rounded-2xl overflow-hidden border border-slate-800 bg-[#0E131B] shadow-sm flex flex-col ${
      isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen p-4 bg-slate-950' : 'h-full'
    }`}>
      {/* TradingView Header Toolbar */}
      <div className={`px-3 py-2 border-b flex flex-wrap gap-2 items-center justify-between text-xs font-bold shrink-0 ${
        chartTheme === 'dark' ? 'bg-[#141B26] border-slate-800 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
      }`}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <BarChart2 className="w-4 h-4 text-[#E4002E]" />
          <span className="font-extrabold uppercase tracking-wider">TradingView Advanced Chart</span>
          <span title={`Chart feed: ${tvSymbol || 'unavailable'}`} className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 uppercase">
            {marketInstrument(symbol)?.displaySymbol || symbol}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Reload / Refresh */}
          <button
            onClick={() => {
              setIsLoading(true);
              setReloadKey(prev => prev + 1);
            }}
            className={`p-1.5 rounded-md border transition cursor-pointer ${
              chartTheme === 'dark'
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:text-black'
            }`}
            title="Reload Chart"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {/* Theme Toggle */}
          <button
            onClick={() => {
              setIsLoading(true);
              setChartTheme(prev => prev === 'light' ? 'dark' : 'light');
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition cursor-pointer ${
              chartTheme === 'dark'
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {chartTheme === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode'}
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className={`p-1.5 rounded-md border transition cursor-pointer ${
              chartTheme === 'dark'
                ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:text-black'
            }`}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* TradingView Chart Embed Container */}
      <div 
        className="w-full relative flex-1 min-h-[360px]" 
        style={{ height: isFullscreen ? 'calc(100vh - 60px)' : (typeof height === 'number' ? `${height}px` : height) }}
      >
        {tvSymbol ? (
          <>
            {isLoading && (
              <div className="absolute inset-0 bg-[#0B0F17] flex flex-col items-center justify-center gap-3 z-10">
                <RefreshCw className="w-6 h-6 text-[#E4002E] animate-spin" />
                <span className="text-xs text-slate-400 font-mono">Loading TradingView feed for {symbol}...</span>
              </div>
            )}
            <iframe
              key={`${tvSymbol}-${chartTheme}-${reloadKey}`}
              src={iframeSrc}
              title={`TradingView Chart - ${tvSymbol}`}
              className="w-full h-full border-0"
              onLoad={() => setIsLoading(false)}
              allow="transparency"
              loading="lazy"
            />
          </>
        ) : marketInstrument(symbol) ? (
          <InstrumentHistoryChart symbol={symbol} height={height} theme={chartTheme} />
        ) : (
          <div className="absolute inset-0 bg-[#0B0F17] flex items-center justify-center p-6 text-center text-sm text-slate-400">
            Chart unavailable for this unknown instrument. No unrelated market feed was substituted.
          </div>
        )}
      </div>
    </div>
  );
}
