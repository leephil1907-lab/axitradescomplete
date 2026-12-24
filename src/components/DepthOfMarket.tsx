import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Clock, Layers } from 'lucide-react';
import type { MarketQuote } from '../types';
import { formatPrice } from '../lib/quoteDisplay';
import { marketInstrument } from '../lib/market';

/**
 * Depth of Market (DOM) — the MT5 scalping ladder, adapted honestly to this
 * platform's feed.
 *
 * The live feed publishes a last price, not a full order book, so — exactly
 * as MT5 describes for over-the-counter instruments — the ladder is formed
 * from the broker-side quote: price levels stepped away from the current
 * price by the instrument's step. Levels are therefore *indicative*: best
 * ask/bid execute at the account's available price, and clicking deeper
 * levels places pending stop orders (Buy Stop above, Sell Stop below), with
 * Buy/Sell Limit shortcuts at the touch. Own working orders and position
 * SL/TP levels are marked in the centre column (MT5's "Trade" column).
 *
 * Time & Sales and the tick chart are built from ticks this panel observes
 * while open (price changes of the selected instrument).
 */

export interface DomWorkingOrder {
  id: string;
  side: 'BUY' | 'SELL';
  orderType: 'LIMIT' | 'STOP';
  price: number;
  volume: number;
}

export interface DomPositionLevel {
  side: 'BUY' | 'SELL';
  stopLoss?: number | null;
  takeProfit?: number | null;
}

export interface DomIntentLevels {
  stopLoss?: number;
  takeProfit?: number;
}

export interface DomLadder {
  asks: number[];
  bids: number[];
  bestAsk: number;
  bestBid: number;
  step: number;
}

/** Ladder spacing: at least one instrument pip, scaled so deep levels stay readable on large prices (e.g. BTC). */
export function domStepFor(symbol: string, price: number): number {
  const pip = marketInstrument(symbol)?.pipSize;
  const floor = Number.isFinite(pip) && pip > 0 ? pip : 0;
  return Math.max(floor, price * 0.0002);
}

export function buildDomLadder(price: number, step: number, levels = 6): DomLadder {
  const bestAsk = price + step;
  const bestBid = price - step;
  return {
    step,
    bestAsk,
    bestBid,
    asks: Array.from({ length: levels }, (_, i) => bestAsk + i * step),
    bids: Array.from({ length: levels }, (_, i) => bestBid - i * step),
  };
}

interface DomTick {
  ts: number;
  price: number;
  dir: 'buy' | 'sell' | 'flat';
}

const MAX_TICKS = 60;

function orderTag(order: DomWorkingOrder): string {
  const side = order.side === 'BUY' ? 'B' : 'S';
  const kind = order.orderType === 'LIMIT' ? 'L' : 'S';
  return `${side}${kind} ${order.volume.toFixed(2)}`;
}

export default function DepthOfMarket({
  symbol,
  quote,
  volume,
  onVolumeChange,
  onMarket,
  onPending,
  workingOrders = [],
  positionLevels = [],
  disabled = false,
  className = '',
}: {
  symbol: string;
  quote?: MarketQuote | null;
  volume: number;
  onVolumeChange?: (value: number) => void;
  onMarket: (side: 'BUY' | 'SELL', levels: DomIntentLevels) => void;
  onPending: (side: 'BUY' | 'SELL', orderType: 'LIMIT' | 'STOP', price: number, levels: DomIntentLevels) => void;
  workingOrders?: DomWorkingOrder[];
  positionLevels?: DomPositionLevel[];
  disabled?: boolean;
  className?: string;
}) {
  const [showTicks, setShowTicks] = useState(true);
  const [showSales, setShowSales] = useState(true);
  const [volumeText, setVolumeText] = useState(() => String(volume));
  const [slText, setSlText] = useState('');
  const [tpText, setTpText] = useState('');
  const [ticks, setTicks] = useState<DomTick[]>([]);
  const lastPriceRef = useRef<number | null>(null);

  // Keep the volume box in step when the parent ticket volume changes.
  useEffect(() => { setVolumeText(String(volume)); }, [volume]);
  // A new instrument starts a fresh tape.
  useEffect(() => {
    setTicks([]);
    lastPriceRef.current = null;
  }, [symbol]);
  // Record every price change of the selected instrument as a tick.
  const livePrice = quote?.price;
  useEffect(() => {
    if (typeof livePrice !== 'number' || !Number.isFinite(livePrice) || livePrice <= 0) return;
    const prev = lastPriceRef.current;
    if (prev === livePrice) return;
    const dir: DomTick['dir'] = prev === null ? 'flat' : livePrice > prev ? 'buy' : 'sell';
    lastPriceRef.current = livePrice;
    setTicks((current) => [{ ts: Date.now(), price: livePrice, dir }, ...current].slice(0, MAX_TICKS));
  }, [livePrice]);

  const price = typeof livePrice === 'number' && Number.isFinite(livePrice) && livePrice > 0 ? livePrice : null;
  const ladder = useMemo(() => (price !== null ? buildDomLadder(price, domStepFor(symbol, price)) : null), [price, symbol]);
  const fmt = (value: number) => formatPrice(symbol, { price: value });

  const intentLevels = (): DomIntentLevels => {
    const sl = Number(slText);
    const tp = Number(tpText);
    return {
      stopLoss: slText.trim() !== '' && Number.isFinite(sl) && sl > 0 ? sl : undefined,
      takeProfit: tpText.trim() !== '' && Number.isFinite(tp) && tp > 0 ? tp : undefined,
    };
  };

  const tagsForLevel = (level: number): string[] => {
    if (!ladder) return [];
    const tolerance = ladder.step * 0.51;
    const tags: string[] = [];
    for (const order of workingOrders) {
      if (Math.abs(order.price - level) <= tolerance) tags.push(orderTag(order));
    }
    for (const position of positionLevels) {
      if (position.stopLoss != null && Math.abs(position.stopLoss - level) <= tolerance && !tags.includes('SL')) tags.push('SL');
      if (position.takeProfit != null && Math.abs(position.takeProfit - level) <= tolerance && !tags.includes('TP')) tags.push('TP');
    }
    return tags;
  };

  const commitVolume = (text: string) => {
    setVolumeText(text);
    const value = Number(text);
    if (Number.isFinite(value) && value > 0) onVolumeChange?.(value);
  };

  const chartTicks = useMemo(() => [...ticks].reverse().slice(-40), [ticks]);
  const chartPoints = useMemo(() => {
    if (chartTicks.length < 2) return null;
    const prices = chartTicks.map((t) => t.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || 1;
    return chartTicks.map((tick, i) => ({
      x: (i / (chartTicks.length - 1)) * 100,
      y: 28 - ((tick.price - min) / span) * 24 + 2,
      dir: tick.dir,
    }));
  }, [chartTicks]);

  const inputCls = 'h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs font-mono text-slate-900 outline-none focus:border-slate-400 disabled:bg-slate-50';
  const labelCls = 'mb-1 block text-[9px] font-bold uppercase tracking-wider text-slate-500';

  return (
    <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`} aria-labelledby="dom-title">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#E4002E]" aria-hidden="true" />
          <h3 id="dom-title" className="text-xs font-black uppercase tracking-wider text-slate-700">Depth of Market</h3>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-600">{symbol}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTicks((v) => !v)}
            aria-pressed={showTicks}
            title="Show/hide tick chart"
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition cursor-pointer ${showTicks ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-500 hover:text-slate-700'}`}
          >
            <Activity className="h-3 w-3" aria-hidden="true" /> Ticks
          </button>
          <button
            type="button"
            onClick={() => setShowSales((v) => !v)}
            aria-pressed={showSales}
            title="Show/hide Time & Sales"
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition cursor-pointer ${showSales ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-500 hover:text-slate-700'}`}
          >
            <Clock className="h-3 w-3" aria-hidden="true" /> Time &amp; Sales
          </button>
        </div>
      </header>

      <div className="px-4 pt-3">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className={labelCls} htmlFor="dom-volume">Volume (lots)</label>
            <input id="dom-volume" type="number" min="0.01" step="0.01" inputMode="decimal" value={volumeText} disabled={disabled || price === null} onChange={(e) => commitVolume(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="dom-sl">Stop loss</label>
            <input id="dom-sl" type="text" inputMode="decimal" placeholder="Optional" value={slText} disabled={disabled || price === null} onChange={(e) => setSlText(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="dom-tp">Take profit</label>
            <input id="dom-tp" type="text" inputMode="decimal" placeholder="Optional" value={tpText} disabled={disabled || price === null} onChange={(e) => setTpText(e.target.value)} className={inputCls} />
          </div>
        </div>
        <p className="mt-1.5 text-[10px] text-slate-400" style={{ marginBottom: 0 }}>
          Click the best ask/bid to trade at market · click deeper levels to place pending stops.
          {ladder ? ` Ladder step ${fmt(ladder.step)}.` : ''}
        </p>
      </div>

      {ladder && price !== null ? (
        <div className="px-4 pt-2">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 px-1 pb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
            <span>Ask · Buy</span>
            <span className="text-center">Trade</span>
            <span className="text-right">Bid · Sell</span>
          </div>
          {[...ladder.asks].reverse().map((level, revIndex) => {
            const askIndex = ladder.asks.length - 1 - revIndex;
            const bidLevel = ladder.bids[askIndex];
            const isBest = askIndex === 0;
            const askTags = tagsForLevel(level);
            const bidTags = tagsForLevel(bidLevel);
            return (
              <div key={level} className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 py-px">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => (isBest ? onMarket('BUY', intentLevels()) : onPending('BUY', 'STOP', level, intentLevels()))}
                  aria-label={isBest ? `Buy at market — best ask ${fmt(level)}` : `Place Buy Stop at ${fmt(level)}`}
                  title={isBest ? 'Buy at market (best ask)' : 'Place Buy Stop order'}
                  className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 font-mono text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${isBest ? 'border-rose-300 bg-rose-100 text-rose-800 hover:bg-rose-200' : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'}`}
                >
                  <span>{fmt(level)}</span>
                  {askTags.length > 0 && <span className="rounded bg-slate-900 px-1 py-px text-[8px] font-black text-white">{askTags.join(' · ')}</span>}
                </button>
                <span className="min-w-[74px] text-center">
                  {isBest && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">≈ {fmt(ladder.bestAsk - ladder.bestBid)}</span>
                  )}
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => (isBest ? onMarket('SELL', intentLevels()) : onPending('SELL', 'STOP', bidLevel, intentLevels()))}
                  aria-label={isBest ? `Sell at market — best bid ${fmt(bidLevel)}` : `Place Sell Stop at ${fmt(bidLevel)}`}
                  title={isBest ? 'Sell at market (best bid)' : 'Place Sell Stop order'}
                  className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 font-mono text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${isBest ? 'border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200' : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
                >
                  {bidTags.length > 0 && <span className="rounded bg-slate-900 px-1 py-px text-[8px] font-black text-white">{bidTags.join(' · ')}</span>}
                  <span>{fmt(bidLevel)}</span>
                </button>
              </div>
            );
          })}

          <div className="flex gap-2 pb-1 pt-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPending('BUY', 'LIMIT', ladder.bestBid, intentLevels())}
              aria-label={`Place Buy Limit at best bid ${fmt(ladder.bestBid)}`}
              className="flex-1 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Buy Limit @ {fmt(ladder.bestBid)}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPending('SELL', 'LIMIT', ladder.bestAsk, intentLevels())}
              aria-label={`Place Sell Limit at best ask ${fmt(ladder.bestAsk)}`}
              className="flex-1 rounded-lg border border-rose-300 bg-white px-3 py-2 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sell Limit @ {fmt(ladder.bestAsk)}
            </button>
          </div>
        </div>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-slate-500">Waiting for live feed…</p>
      )}

      {showTicks && (
        <div className="px-4 pt-1">
          <p className={labelCls}>Tick chart</p>
          {chartPoints ? (
            <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-16 w-full rounded-md border border-slate-100 bg-slate-50" role="img" aria-label={`Tick chart for ${symbol}`}>
              <polyline
                points={chartPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="0.6"
                vectorEffect="non-scaling-stroke"
              />
              {chartPoints.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={p.dir === 'flat' ? 0.9 : 1.3}
                  fill={p.dir === 'buy' ? '#2563EB' : p.dir === 'sell' ? '#E11D48' : '#94A3B8'}
                />
              ))}
            </svg>
          ) : (
            <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-3 text-center text-[11px] text-slate-400">Ticks appear as prices update.</p>
          )}
        </div>
      )}

      {showSales && (
        <div className="px-4 pt-2">
          <p className={labelCls}>Time &amp; Sales</p>
          {ticks.length ? (
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-100">
              {ticks.slice(0, 10).map((tick, i) => (
                <li key={`${tick.ts}-${i}`} className="flex items-center justify-between px-2.5 py-1 font-mono text-[11px]">
                  <span className="text-slate-500">{new Date(tick.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                  <span className="font-bold text-slate-700">{fmt(tick.price)}</span>
                  <span className={`flex items-center gap-1 font-bold ${tick.dir === 'buy' ? 'text-blue-600' : tick.dir === 'sell' ? 'text-rose-600' : 'text-slate-400'}`}>
                    <i className="h-1.5 w-1.5 rounded-full" style={{ background: tick.dir === 'buy' ? '#2563EB' : tick.dir === 'sell' ? '#E11D48' : '#94A3B8' }} aria-hidden="true" />
                    {tick.dir === 'buy' ? 'Buy' : tick.dir === 'sell' ? 'Sell' : '—'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-md border border-slate-100 bg-slate-50 px-3 py-3 text-center text-[11px] text-slate-400">Every price change while this panel is open is recorded here.</p>
          )}
        </div>
      )}

      <p className="px-4 py-3 text-[10px] leading-relaxed text-slate-400" style={{ marginBottom: 0 }}>
        Indicative OTC-style ladder formed from the last price and the instrument step — the live feed publishes last price only, so there is no full order
        book behind these levels. Market orders execute at your account&apos;s available prices.
      </p>
    </section>
  );
}
