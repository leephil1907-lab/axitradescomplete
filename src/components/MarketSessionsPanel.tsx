import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Globe, Zap, ArrowUpRight, Sun, Search, Bot, ChevronLeft, ChevronRight } from 'lucide-react';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { CanonicalInstrument, MarketQuote } from '../types';
import { marketQuote } from '../lib/market';
import { formatPrice, formatChange, formatSpread, hasPrice } from '../lib/quoteDisplay';
import {
  sessionStates, sessionOverlaps, nextSession, formatCountdown,
  canTradeClass, marketStatus, type SessionState,
} from '../lib/marketSessions';

/**
 * Global trading sessions.
 *
 * Everything here is derived from the clock and the IANA timezone database at
 * the moment it renders — local time per centre, the DST flag actually in
 * force, which centres are open, which overlaps are live, and how long they
 * have left. Nothing is hard-coded to "look right" at one time of day.
 *
 * Styling comes from the .term-* classes so this panel reads as part of the
 * same product as the homepage (Axi Saans display type, cream paper, hairline
 * rules) rather than as a generic dashboard widget.
 */

const DAY = 24 * 60;

/** Directory rows per page — the full catalogue stays one click away, not one endless scroll. */
const PAGE_SIZE = 12;

function stripMinutes(m: number) {
  const v = ((m % DAY) + DAY) % DAY;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

function SessionRow({ s }: { s: SessionState }) {
  return (
    <li className="term-session">
      <span className={`term-session-dot${s.open ? ' open' : ''}`} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>
        <p className="term-session-name">
          {s.name}
          <span className="term-session-offset">{s.utcOffset}{s.dst ? ' · DST' : ''}</span>
        </p>
        <p className="term-session-window">
          {stripMinutes(s.openUtc)}–{stripMinutes(s.closeUtc)} UTC · {s.keyInstruments.slice(0, 3).join(' · ')}
        </p>
      </div>
      <div className="term-session-time">
        <p className="term-session-clock">{s.localTime}</p>
        <p className={`term-session-state${s.open ? ' open' : ''}`}>
          {s.open ? `closes in ${formatCountdown(s.minutesUntilClose)}` : `opens in ${formatCountdown(s.minutesUntilOpen)}`}
        </p>
      </div>
    </li>
  );
}

/** Price that flashes green/red as the live feed ticks it up or down. */
function TickPrice({ symbol, quote, emptyText = 'No feed' }: { symbol: string; quote?: MarketQuote; emptyText?: string }) {
  const price = quote && hasPrice(quote) ? quote.price : null;
  const prevRef = useRef<number | null>(null);
  const [dir, setDir] = useState<'up' | 'down' | null>(null);
  useEffect(() => {
    if (price === null) return;
    const prev = prevRef.current;
    prevRef.current = price;
    if (prev === null || prev === price) return;
    setDir(price > prev ? 'up' : 'down');
    const timer = window.setTimeout(() => setDir(null), 650);
    return () => window.clearTimeout(timer);
  }, [price]);
  if (price === null || !quote) {
    return <span style={{ color: 'var(--term-muted)' }}>{emptyText}</span>;
  }
  return (
    <span
      className="term-num"
      style={{
        color: dir === 'up' ? 'var(--term-up)' : dir === 'down' ? 'var(--term-down)' : 'var(--term-ink)',
        transition: 'color .5s ease',
      }}
    >
      {formatPrice(symbol, quote)}
    </span>
  );
}

/** Tiny sparkline from the quote's recent price history (real feed data only). */
function MiniSparkline({ quote }: { quote?: MarketQuote }) {
  const data = (quote?.history ?? []).filter((v) => Number.isFinite(v) && v > 0).slice(-24);
  if (data.length < 2) return <span style={{ color: 'var(--term-muted)', fontSize: '0.7rem' }}>—</span>;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const w = 72;
  const h = 22;
  const pad = 2;
  const points = data
    .map((v, i) => `${(pad + (i / (data.length - 1)) * (w - pad * 2)).toFixed(1)},${(pad + (1 - (v - min) / range) * (h - pad * 2)).toFixed(1)}`)
    .join(' ');
  const up = data[data.length - 1] >= data[0];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ overflow: 'visible' }}>
      <polyline points={points} fill="none" stroke={up ? 'var(--term-up)' : 'var(--term-down)'} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function instrumentStatus(instrument: CanonicalInstrument, now: Date) {
  // Use the catalogue's asset class as the authority. Do not infer crypto from
  // ticker prefixes: that incorrectly labels newer coins as equity sessions.
  if (instrument.assetClass === 'Crypto') return marketStatus('BTCUSD', now);
  if (instrument.assetClass === 'Forex') return marketStatus('EURUSD', now);
  if (instrument.assetClass === 'Indices') return marketStatus('US500', now);
  if (instrument.assetClass === 'Shares') return marketStatus('AAPL', now);
  return marketStatus(instrument.symbol, now);
}

export default function MarketSessionsPanel({ className = '', quotes, onTrade, onBot }: {
  className?: string;
  quotes?: Record<string, MarketQuote>;
  onTrade?: (symbol: string) => void;
  onBot?: (symbol: string) => void;
}) {
  const [now, setNow] = useState(() => new Date());
  const [instrumentQuery, setInstrumentQuery] = useState('');
  const [instrumentClass, setInstrumentClass] = useState('All');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Recompute on a 1s clock, but cheaply: the timezone maths is memoised per minute.
  const states = useMemo(() => sessionStates(now), [Math.floor(now.getTime() / 60_000)]);
  const overlaps = useMemo(() => sessionOverlaps(now), [Math.floor(now.getTime() / 60_000)]);
  const upcoming = nextSession(now);
  const crypto = canTradeClass('crypto', now);

  const openCount = states.filter(s => s.open).length;
  const peak = overlaps.find(o => o.active && o.intensity === 'peak') ?? overlaps.find(o => o.active);
  const nowPct = ((now.getUTCHours() * 60 + now.getUTCMinutes()) / DAY) * 100;

  const filteredInstruments = useMemo(() => CANONICAL_INSTRUMENTS.filter(instrument => {
    const matchesClass = instrumentClass === 'All'
      || (instrumentClass === 'Perps' ? instrument.assetClass === 'Crypto' : instrument.assetClass === instrumentClass);
    const query = instrumentQuery.trim().toLowerCase();
    const matchesQuery = !query || [instrument.symbol, instrument.displaySymbol, instrument.name, instrument.exchange]
      .some(value => value.toLowerCase().includes(query));
    return matchesClass && matchesQuery;
  }), [instrumentClass, instrumentQuery]);
  const pageCount = Math.max(1, Math.ceil(filteredInstruments.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageInstruments = filteredInstruments.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  useEffect(() => { setPage(0); }, [instrumentClass, instrumentQuery]);

  return (
    <section className={`term-card px-4 py-5 sm:px-6 ${className}`} aria-labelledby="sessions-title">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <span
            className="flex shrink-0 items-center justify-center"
            style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--color-axi-ink)', color: '#fff' }}
            aria-hidden="true"
          >
            <Globe size={16} />
          </span>
          <div>
            <p className="term-eyebrow" style={{ margin: '0 0 0.15rem' }}>///SESSIONS</p>
            <h2 id="sessions-title" className="term-heading" style={{ fontSize: '1.15rem' }}>Global market sessions</h2>
            <p className="term-sub" style={{ fontSize: '0.78rem', marginTop: '0.3rem' }}>
              Local clocks include the daylight-saving offset in force right now.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className={`term-chip${openCount ? ' live' : ''}`}>
                <span className="dot" aria-hidden="true" />
                {openCount ? `${openCount} open now` : 'All closed'}
              </span>
              {crypto.open && <span className="term-chip live"><span className="dot" aria-hidden="true" />Crypto 24/7</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="term-chip"><Clock size={12} aria-hidden="true" /> UTC {stripMinutes(now.getUTCHours() * 60 + now.getUTCMinutes())}</span>
          <span className="term-chip">Local {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </header>

      {peak ? (
        <p className="mt-4 flex items-start gap-2.5" style={{ background: '#F1F7F3', border: '1px solid #D6E7DC', borderRadius: 10, padding: '0.7rem 0.85rem' }}>
          <Zap size={14} style={{ marginTop: 2, flex: 'none', color: '#0B7A4B' }} aria-hidden="true" />
          <span style={{ fontSize: '0.78rem', lineHeight: 1.45, color: '#2A2A30' }}>
            <strong style={{ fontWeight: 600 }}>{peak.label} overlap · {formatCountdown(peak.minutesRemaining)} left.</strong>{' '}
            <span style={{ color: 'var(--term-muted)' }}>{peak.detail}</span>
          </span>
        </p>
      ) : (
        <p className="mt-4" style={{ fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--term-muted)', background: '#FBFAF7', border: '1px solid var(--term-line)', borderRadius: 10, padding: '0.7rem 0.85rem' }}>
          No session overlap is live right now.
          {upcoming && <> Next: <strong style={{ color: 'var(--term-ink)', fontWeight: 600 }}>{upcoming.name}</strong> opens in <strong style={{ color: 'var(--term-red)', fontWeight: 600 }}>{formatCountdown(upcoming.minutesUntilOpen)}</strong>.</>}
        </p>
      )}

      {/* 24-hour UTC timeline. A session that runs past 24:00 UTC is drawn as two
          segments, otherwise the block is clipped at the right edge and the left
          of the day looks empty when it is not. */}
      <div className="mt-4">
        <div className="flex items-center justify-between" style={{ marginBottom: '0.4rem' }}>
          <p className="term-eyebrow" style={{ margin: 0 }}>24-hour UTC timeline</p>
          <div className="hidden gap-3 sm:flex" style={{ fontSize: '0.62rem', color: 'var(--term-muted)' }}>
            {overlaps.map(o => (
              <span key={o.id} className="flex items-center gap-1">
                <i
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: o.intensity === 'peak' ? '#0B7A4B' : o.intensity === 'high' ? '#D98324' : '#C9C6BE' }}
                />
                {o.label}
              </span>
            ))}
          </div>
        </div>
        <div className="relative h-12 sm:h-10" style={{ borderRadius: 8, background: '#F5F2EB', border: '1px solid var(--term-line)', overflow: 'hidden' }}>
          {states.flatMap(s => {
            const wraps = s.closeUtc <= s.openUtc;
            const segments = wraps
              ? [{ left: s.startPct, width: 100 - s.startPct, label: true }, { left: 0, width: ((s.closeUtc % DAY) / DAY) * 100, label: false }]
              : [{ left: s.startPct, width: s.widthPct, label: true }];
            return segments.map((seg, i) => (
              <div key={`${s.id}-${i}`} className="absolute inset-y-0" style={{ left: `${seg.left}%`, width: `${seg.width}%` }}>
                <div
                  className="h-full w-full"
                  style={{ background: s.open ? 'rgba(227,0,15,0.13)' : 'rgba(19,19,22,0.07)', borderRight: '1px solid rgba(255,255,255,0.85)' }}
                />
                {seg.label && <span className="term-timeline-name">{s.name}</span>}
              </div>
            ));
          })}
          {overlaps.filter(o => o.intensity !== 'moderate').map(o => (
            <div
              key={o.id}
              className="absolute inset-y-0"
              style={{
                left: `${(o.startUtc / DAY) * 100}%`,
                width: `${((o.endUtc - o.startUtc) / DAY) * 100}%`,
                background: o.intensity === 'peak' ? 'rgba(11,122,75,0.16)' : 'rgba(217,131,36,0.14)',
              }}
            />
          ))}
          <div className="absolute inset-y-0 w-px" style={{ left: `${nowPct}%`, background: 'var(--term-ink)' }} aria-hidden="true" />
          <span
            className="absolute bottom-0.5 -translate-x-1/2"
            style={{ left: `${nowPct}%`, background: 'var(--term-ink)', color: '#fff', fontSize: '0.65rem', fontWeight: 600, padding: '1px 5px', borderRadius: 3 }}
          >
            now
          </span>
        </div>
        <div className="term-timeline-scale" style={{ marginTop: '0.3rem' }}>
          {['00', '06', '12', '18', '24'].map(t => <span key={t}>{t}:00</span>)}
        </div>
      </div>

      <ul className="mt-3" style={{ border: '1px solid var(--term-line)', borderRadius: 10, overflow: 'hidden' }}>
        {states.map(s => <SessionRow key={s.id} s={s} />)}
      </ul>

      <section className="mt-5" aria-labelledby="instrument-sessions-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="term-eyebrow" style={{ margin: '0 0 0.15rem' }}>///INSTRUMENT DIRECTORY</p>
            <h3 id="instrument-sessions-title" className="term-heading" style={{ fontSize: '1rem' }}>All tradable markets</h3>
            <p className="term-sub" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
              Complete catalogue with indicative hours and current market status.
            </p>
          </div>
          <span className="term-chip">{CANONICAL_INSTRUMENTS.length} instruments</span>
        </div>

        <label className="mt-3 flex min-h-11 items-center gap-2 rounded-lg border px-3.5 py-2.5" style={{ borderColor: 'var(--term-line)', background: '#fff' }}>
          <Search size={15} style={{ color: 'var(--term-muted)', flex: 'none' }} aria-hidden="true" />
          <input
            aria-label="Search trading instruments"
            value={instrumentQuery}
            onChange={event => setInstrumentQuery(event.target.value)}
            placeholder="Search by name or ticker..."
            className="w-full bg-transparent text-base outline-none sm:text-sm"
            style={{ color: 'var(--term-ink)' }}
          />
        </label>

        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter instruments by asset class">
          {['All', 'Forex', 'Crypto', 'Perps', 'Indices', 'Commodities', 'Shares'].map(category => (
            <button
              key={category}
              type="button"
              onClick={() => setInstrumentClass(category)}
              aria-pressed={instrumentClass === category}
              className="min-h-9 whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-semibold transition-colors"
              style={{
                borderColor: instrumentClass === category ? 'var(--term-ink)' : 'var(--term-line)',
                background: instrumentClass === category ? 'var(--term-ink)' : '#fff',
                color: instrumentClass === category ? '#fff' : 'var(--term-muted)',
              }}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border" style={{ borderColor: 'var(--term-line)' }}>
          <div className="hidden grid-cols-[minmax(0,1.7fr)_0.9fr_0.8fr_0.8fr_1.1fr_1.3fr_0.8fr_auto] items-center gap-3 px-3 py-2 lg:grid" style={{ background: '#F7F5F0', color: 'var(--term-muted)', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>
            <span>Instrument</span><span>Price</span><span>Change</span><span>Spread</span><span>Last prices</span><span>Trading hours</span><span>Status</span><span aria-hidden="true" />
          </div>
          <ul>
            {pageInstruments.map(instrument => {
              const status = instrumentStatus(instrument, now);
              const quote = quotes ? marketQuote(quotes, instrument.symbol) : undefined;
              const live = hasPrice(quote);
              const feedLive = Boolean(quote && live && quote.status === 'live' && !quote.stale);
              const feedStale = Boolean(quote && live && quote.stale);
              const spread = quote ? formatSpread(instrument.symbol, quote) : null;
              const delta = quote ? formatChange(quote) : '—';
              const positive = quote?.changeAvailable !== false && (quote?.change ?? 0) >= 0;
              return (
                <li
                  key={instrument.id}
                  onClick={onTrade ? () => onTrade(instrument.symbol) : undefined}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t px-3.5 py-3.5 lg:grid-cols-[minmax(0,1.7fr)_0.9fr_0.8fr_0.8fr_1.1fr_1.3fr_0.8fr_auto] lg:px-3 lg:py-2.5 ${onTrade ? 'cursor-pointer transition-colors hover:bg-[#FBFAF7]' : ''}`}
                  style={{ borderColor: 'var(--term-line)' }}
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-semibold" style={{ color: 'var(--term-ink)' }}>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: status.open ? '#218653' : '#B78335' }} aria-hidden="true" />
                      {instrument.displaySymbol}
                      {feedLive && <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full" style={{ background: '#218653' }} aria-label="Live price" />}
                      {feedStale && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: '#D98324' }} aria-label="Stale price" />}
                      <span className="rounded px-1 py-0.5 text-[0.58rem] font-bold uppercase tracking-wide" style={{ background: '#F5F2EB', color: 'var(--term-muted)' }}>{instrument.assetClass === 'Crypto' ? 'Perps' : instrument.assetClass}</span>
                    </p>
                    <p className="truncate text-xs" style={{ color: 'var(--term-muted)' }}>{instrument.name} · {instrument.exchange}</p>
                    <p className="text-xs lg:hidden" style={{ color: 'var(--term-muted)' }}>
                      <TickPrice symbol={instrument.symbol} quote={quote} emptyText="Waiting for live feed" /> · <span style={{ color: positive ? 'var(--term-up)' : 'var(--term-down)' }}>{delta}</span>
                    </p>
                  </div>
                  <span className="hidden lg:block"><TickPrice symbol={instrument.symbol} quote={quote} /></span>
                  <span className="hidden text-xs font-semibold lg:block" style={{ color: positive ? 'var(--term-up)' : 'var(--term-down)' }}>{delta}</span>
                  <span className="hidden text-xs lg:block" style={{ color: 'var(--term-muted)' }}>{spread ?? '—'}</span>
                  <span className="hidden lg:block"><MiniSparkline quote={quote} /></span>
                  <div className="hidden min-w-0 lg:block">
                    <p className="text-xs font-medium" style={{ color: 'var(--term-ink)' }}>{status.label}</p>
                    <p className="text-[0.65rem]" style={{ color: 'var(--term-muted)' }}>{status.timezone}</p>
                  </div>
                  <span className="hidden w-fit items-center gap-1.5 rounded-full px-2 py-1 text-[0.65rem] font-semibold lg:inline-flex" style={{ background: status.open ? '#EAF5EE' : '#F5F1E8', color: status.open ? '#176B43' : '#8A6226' }}>
                    <i className="h-1.5 w-1.5 rounded-full" style={{ background: status.open ? '#218653' : '#B78335' }} />
                    {status.open ? 'Open' : 'Closed'}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[0.65rem] font-semibold lg:hidden" style={{ background: status.open ? '#EAF5EE' : '#F5F1E8', color: status.open ? '#176B43' : '#8A6226' }}>
                      <i className="h-1.5 w-1.5 rounded-full" style={{ background: status.open ? '#218653' : '#B78335' }} />
                      {status.open ? 'Open' : 'Closed'}
                    </span>
                    {onTrade && (
                      <button type="button" onClick={event => { event.stopPropagation(); onTrade(instrument.symbol); }} className="inline-flex min-h-9 items-center rounded-lg px-3 py-2 text-xs font-bold text-white transition cursor-pointer lg:min-h-0 lg:px-2.5 lg:py-1.5 lg:text-[0.68rem]" style={{ background: 'var(--term-ink)' }}>
                        Trade
                      </button>
                    )}
                    {onBot && (
                      <button type="button" onClick={event => { event.stopPropagation(); onBot(instrument.symbol); }} className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border p-2.5 transition cursor-pointer hover:border-slate-900 lg:min-h-0 lg:min-w-0 lg:p-1.5" style={{ borderColor: 'var(--term-line)', color: 'var(--term-ink)' }} title={`Run bot strategy on ${instrument.displaySymbol}`} aria-label={`Run bot strategy on ${instrument.displaySymbol}`}>
                        <Bot size={14} aria-hidden="true" />
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {filteredInstruments.length === 0 && (
            <p className="px-3 py-6 text-center text-sm" style={{ color: 'var(--term-muted)' }}>No instruments match this search.</p>
          )}
        </div>

        {filteredInstruments.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.68rem]" style={{ color: 'var(--term-muted)', margin: 0 }}>
              Showing {safePage * PAGE_SIZE + 1}–{Math.min(filteredInstruments.length, safePage * PAGE_SIZE + PAGE_SIZE)} of {filteredInstruments.length} instruments
            </p>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setPage(p => Math.max(0, p - 1))} disabled={safePage === 0} aria-label="Previous page of instruments" className="flex min-h-9 items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer lg:min-h-0 lg:px-2.5 lg:py-1.5 lg:text-[0.68rem]" style={{ borderColor: 'var(--term-line)', color: 'var(--term-ink)', background: '#fff' }}>
                <ChevronLeft size={13} aria-hidden="true" /> Prev
              </button>
              <span className="px-1 text-[0.68rem] font-semibold" style={{ color: 'var(--term-muted)' }}>Page {safePage + 1} of {pageCount}</span>
              <button type="button" onClick={() => setPage(p => Math.min(pageCount - 1, p + 1))} disabled={safePage >= pageCount - 1} aria-label="Next page of instruments" className="flex min-h-9 items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer lg:min-h-0 lg:px-2.5 lg:py-1.5 lg:text-[0.68rem]" style={{ borderColor: 'var(--term-line)', color: 'var(--term-ink)', background: '#fff' }}>
                Next <ChevronRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </section>

      <footer className="mt-3 flex flex-wrap items-center justify-between gap-2" style={{ borderTop: '1px solid var(--term-line)', paddingTop: '0.7rem' }}>
        <p className="flex items-start gap-1.5" style={{ fontSize: '0.7rem', lineHeight: 1.45, color: 'var(--term-muted)', margin: 0 }}>
          <Sun size={12} style={{ marginTop: 2, flex: 'none', color: '#D98324' }} aria-hidden="true" />
          Times reflect each exchange's current offset. Sessions are indicative and do not by themselves mean an instrument can be traded here.
        </p>
        <a href="/economic-calendar" className="flex items-center gap-1" style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--term-red)' }}>
          Economic calendar <ArrowUpRight size={11} aria-hidden="true" />
        </a>
      </footer>
    </section>
  );
}
