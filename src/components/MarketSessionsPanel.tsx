import { useEffect, useMemo, useState } from 'react';
import { Clock, Globe, Zap, ArrowUpRight, Sun, Search } from 'lucide-react';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { CanonicalInstrument } from '../types';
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

function instrumentStatus(instrument: CanonicalInstrument, now: Date) {
  // Use the catalogue's asset class as the authority. Do not infer crypto from
  // ticker prefixes: that incorrectly labels newer coins as equity sessions.
  if (instrument.assetClass === 'Crypto') return marketStatus('BTCUSD', now);
  if (instrument.assetClass === 'Forex') return marketStatus('EURUSD', now);
  if (instrument.assetClass === 'Indices') return marketStatus('US500', now);
  if (instrument.assetClass === 'Shares') return marketStatus('AAPL', now);
  return marketStatus(instrument.symbol, now);
}

export default function MarketSessionsPanel({ className = '' }: { className?: string }) {
  const [now, setNow] = useState(() => new Date());
  const [instrumentQuery, setInstrumentQuery] = useState('');
  const [instrumentClass, setInstrumentClass] = useState('All');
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

  return (
    <section className={`term-card ${className}`} aria-labelledby="sessions-title" style={{ padding: '1.15rem 1.15rem 0.9rem' }}>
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
        <div className="relative" style={{ height: 40, borderRadius: 8, background: '#F5F2EB', border: '1px solid var(--term-line)', overflow: 'hidden' }}>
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
            style={{ left: `${nowPct}%`, background: 'var(--term-ink)', color: '#fff', fontSize: '0.55rem', fontWeight: 600, padding: '0 3px', borderRadius: 3 }}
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

        <label className="mt-3 flex items-center gap-2 rounded-lg border px-3 py-2" style={{ borderColor: 'var(--term-line)', background: '#fff' }}>
          <Search size={15} style={{ color: 'var(--term-muted)', flex: 'none' }} aria-hidden="true" />
          <input
            aria-label="Search trading instruments"
            value={instrumentQuery}
            onChange={event => setInstrumentQuery(event.target.value)}
            placeholder="Search by name or ticker..."
            className="w-full bg-transparent text-sm outline-none"
            style={{ color: 'var(--term-ink)' }}
          />
        </label>

        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Filter instruments by asset class">
          {['All', 'Forex', 'Crypto', 'Indices', 'Commodities', 'Shares'].map(category => (
            <button
              key={category}
              type="button"
              onClick={() => setInstrumentClass(category)}
              aria-pressed={instrumentClass === category}
              className="rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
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
          <div className="hidden grid-cols-[minmax(0,1.5fr)_0.8fr_1.2fr_0.8fr] gap-3 px-3 py-2 sm:grid" style={{ background: '#F7F5F0', color: 'var(--term-muted)', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>
            <span>Instrument</span><span>Asset class</span><span>Trading hours</span><span>Status</span>
          </div>
          <ul>
            {CANONICAL_INSTRUMENTS
              .filter(instrument => instrumentClass === 'All' || instrument.assetClass === instrumentClass)
              .filter(instrument => {
                const query = instrumentQuery.trim().toLowerCase();
                return !query || [instrument.symbol, instrument.displaySymbol, instrument.name, instrument.exchange]
                  .some(value => value.toLowerCase().includes(query));
              })
              .map(instrument => {
                const status = instrumentStatus(instrument, now);
                return (
                  <li key={instrument.id} className="grid grid-cols-1 gap-1 border-t px-3 py-2.5 sm:grid-cols-[minmax(0,1.5fr)_0.8fr_1.2fr_0.8fr] sm:items-center sm:gap-3" style={{ borderColor: 'var(--term-line)' }}>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold" style={{ color: 'var(--term-ink)' }}>{instrument.displaySymbol}</p>
                      <p className="truncate text-xs" style={{ color: 'var(--term-muted)' }}>{instrument.name}</p>
                    </div>
                    <span className="text-xs" style={{ color: 'var(--term-muted)' }}>{instrument.assetClass}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium" style={{ color: 'var(--term-ink)' }}>{status.label}</p>
                      <p className="text-[0.65rem]" style={{ color: 'var(--term-muted)' }}>{status.timezone}</p>
                    </div>
                    <span className="inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-1 text-[0.65rem] font-semibold" style={{ background: status.open ? '#EAF5EE' : '#F5F1E8', color: status.open ? '#176B43' : '#8A6226' }}>
                      <i className="h-1.5 w-1.5 rounded-full" style={{ background: status.open ? '#218653' : '#B78335' }} />
                      {status.open ? 'Open' : 'Closed'}
                    </span>
                  </li>
                );
              })}
          </ul>
          {CANONICAL_INSTRUMENTS.filter(instrument => (instrumentClass === 'All' || instrument.assetClass === instrumentClass) && (!instrumentQuery.trim() || [instrument.symbol, instrument.displaySymbol, instrument.name, instrument.exchange].some(value => value.toLowerCase().includes(instrumentQuery.trim().toLowerCase())))).length === 0 && (
            <p className="px-3 py-6 text-center text-sm" style={{ color: 'var(--term-muted)' }}>No instruments match this search.</p>
          )}
        </div>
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
