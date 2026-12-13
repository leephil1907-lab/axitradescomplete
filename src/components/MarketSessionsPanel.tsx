import { useEffect, useMemo, useState } from 'react';
import { Clock, Globe, Zap, Activity, ArrowUpRight, Sun } from 'lucide-react';
import {
  sessionStates, sessionOverlaps, nextSession, formatCountdown,
  canTradeClass, type SessionState,
} from '../lib/marketSessions';

/**
 * Advanced global trading-sessions panel.
 *
 * Everything on this panel is derived from the clock and the IANA timezone
 * database at the moment it renders — local time per centre, the DST flag that is
 * actually in force, which centres are open, the overlaps that are live and how
 * long they have left. Nothing is hard-coded to "look right" at one time of day,
 * and the timeline is recomputed every second.
 */

const DAY = 24 * 60;

function stripMinutes(m: number) {
  const v = ((m % DAY) + DAY) % DAY;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

function SessionRow({ s }: { s: SessionState }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <span className={`h-2 w-2 shrink-0 rounded-full ${s.open ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,.15)]' : 'bg-slate-300'}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">
          {s.name}
          <span className="ml-2 text-[11px] font-medium text-slate-400">{s.utcOffset}{s.dst ? ' · DST' : ''}</span>
        </p>
        <p className="truncate text-[11px] text-slate-500">
          {stripMinutes(s.openUtc)}–{stripMinutes(s.closeUtc)} UTC · {s.keyInstruments.slice(0, 3).join(' · ')}
        </p>
      </div>
      <div className="text-right">
        <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">{s.localTime}</p>
        <p className={`text-[11px] font-semibold ${s.open ? 'text-emerald-600' : 'text-slate-400'}`}>
          {s.open ? `closes in ${formatCountdown(s.minutesUntilClose)}` : `opens in ${formatCountdown(s.minutesUntilOpen)}`}
        </p>
      </div>
    </li>
  );
}

export default function MarketSessionsPanel({ className = '' }: { className?: string }) {
  const [now, setNow] = useState(() => new Date());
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
    <section className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 ${className}`} aria-labelledby="sessions-title">
      <header className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Globe className="h-5 w-5 text-[#F5CE47]" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="sessions-title" className="text-base font-semibold text-slate-900">Global market sessions</h2>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${openCount ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600' : 'border-slate-200 bg-slate-100 text-slate-500'}`}>
                {openCount ? `${openCount} open now` : 'All closed'}
              </span>
              {crypto.open && (
                <span className="rounded-full border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-600">Crypto 24/7</span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Local clocks include the daylight-saving offset in force right now.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 rounded-xl bg-slate-950 px-3.5 py-2 font-mono text-xs font-semibold text-white">
            <Clock className="h-3.5 w-3.5 text-[#F5CE47]" aria-hidden="true" /> UTC {stripMinutes(now.getUTCHours() * 60 + now.getUTCMinutes())}
          </span>
          <span className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs font-semibold text-slate-700">
            <Activity className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> Local {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </header>

      {peak ? (
        <p className={`mt-4 flex items-start gap-2.5 rounded-xl p-3 text-white ${peak.intensity === 'peak' ? 'bg-gradient-to-r from-emerald-600 to-teal-700' : 'bg-gradient-to-r from-blue-600 to-indigo-700'}`}>
          <Zap className="mt-0.5 h-4 w-4 shrink-0 text-yellow-300" aria-hidden="true" />
          <span className="text-xs font-medium">
            <b className="font-semibold uppercase tracking-wide">{peak.label} overlap · {formatCountdown(peak.minutesRemaining)} left.</b>{' '}
            {peak.detail}
          </span>
        </p>
      ) : (
        <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-600">
          No session overlap is live right now.
          {upcoming && <> Next: <b className="font-semibold text-slate-900">{upcoming.name}</b> opens in <b className="font-semibold text-[#E3000F]">{formatCountdown(upcoming.minutesUntilOpen)}</b>.</>}
        </p>
      )}

      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">24-hour UTC timeline</p>
          <div className="hidden gap-3 text-[10px] font-medium text-slate-500 sm:flex">
            {overlaps.map(o => (
              <span key={o.id} className="flex items-center gap-1">
                <i className={`h-2 w-2 rounded-sm ${o.intensity === 'peak' ? 'bg-emerald-500' : o.intensity === 'high' ? 'bg-blue-500' : 'bg-slate-400'}`} aria-hidden="true" />
                {o.label}
              </span>
            ))}
          </div>
        </div>
        <div className="relative h-12 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {states.flatMap(s => {
            // A session that runs past 24:00 UTC must be drawn as two segments,
            // otherwise the block is clipped at the right edge and the left of
            // the day looks empty when it is not.
            const wraps = s.closeUtc <= s.openUtc;
            const segments = wraps
              ? [{ left: s.startPct, width: 100 - s.startPct, label: true }, { left: 0, width: ((s.closeUtc % 1440) / 1440) * 100, label: false }]
              : [{ left: s.startPct, width: s.widthPct, label: true }];
            return segments.map((seg, i) => (
              <div key={`${s.id}-${i}`} className="absolute inset-y-0" style={{ left: `${seg.left}%`, width: `${seg.width}%` }}>
                <div className={`h-full w-full ${s.open ? 'bg-emerald-400/25' : 'bg-slate-200/60'}`} />
                {seg.label && <span className="absolute inset-x-0 top-1 truncate px-1 text-[9px] font-semibold uppercase tracking-wide text-slate-600">{s.name}</span>}
              </div>
            ));
          })}
          {overlaps.filter(o => o.intensity !== 'moderate').map(o => (
            <div key={o.id} className={`absolute inset-y-0 border-x border-white/60 ${o.intensity === 'peak' ? 'bg-emerald-500/20' : 'bg-blue-500/15'}`}
              style={{ left: `${(o.startUtc / DAY) * 100}%`, width: `${((o.endUtc - o.startUtc) / DAY) * 100}%` }} />
          ))}
          <div className="absolute inset-y-0 w-px bg-[#E3000F]" style={{ left: `${nowPct}%` }} aria-hidden="true" />
          <span className="absolute bottom-0.5 -translate-x-1/2 rounded bg-[#E3000F] px-1 text-[9px] font-semibold text-white" style={{ left: `${nowPct}%` }}>now</span>
        </div>
        <div className="mt-1 flex justify-between font-mono text-[9px] text-slate-400">
          {['00', '06', '12', '18', '24'].map(t => <span key={t}>{t}:00</span>)}
        </div>
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {states.map(s => <SessionRow key={s.id} s={s} />)}
      </ul>

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          Times reflect each exchange&apos;s current offset; sessions are indicative and do not by themselves mean an instrument can be traded here.
        </p>
        <a href="/economic-calendar" className="flex items-center gap-1 text-[11px] font-semibold text-[#E3000F] hover:underline">
          Economic calendar <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </a>
      </footer>
    </section>
  );
}
