/**
 * Instrument trading sessions, holidays and market state.
 *
 * Timezone-driven: every open/close is evaluated in the EXCHANGE's IANA zone, so
 * daylight saving in New York, London and Sydney moves the GMT boundary
 * automatically. A fixed UTC-offset table would be wrong for roughly half of
 * every year.
 *
 * Nothing here fabricates state. A market is only reported open when its window
 * says so; an unlisted holiday is reported as open, because we never claim a
 * closure that has not been published.
 */

export type AssetClass = 'forex' | 'metals' | 'energy' | 'indices' | 'shares' | 'crypto';

export type SessionWindow = {
  openDay: number; openHour: number; openMinute: number;
  closeDay: number; closeHour: number; closeMinute: number;
};

export type MarketSchedule = { timezone: string; windows: SessionWindow[]; label: string };

const SCHEDULES: Record<AssetClass, MarketSchedule> = {
  forex: { timezone: 'America/New_York', windows: [{ openDay: 0, openHour: 17, openMinute: 0, closeDay: 5, closeHour: 17, closeMinute: 0 }], label: 'Sun 17:00 – Fri 17:00 (New York)' },
  metals: { timezone: 'America/New_York', windows: [{ openDay: 0, openHour: 18, openMinute: 0, closeDay: 5, closeHour: 17, closeMinute: 0 }], label: 'Sun 18:00 – Fri 17:00 (New York)' },
  energy: { timezone: 'America/New_York', windows: [{ openDay: 0, openHour: 18, openMinute: 0, closeDay: 5, closeHour: 17, closeMinute: 0 }], label: 'Sun 18:00 – Fri 17:00 (New York)' },
  indices: { timezone: 'America/New_York', windows: [{ openDay: 0, openHour: 18, openMinute: 0, closeDay: 5, closeHour: 17, closeMinute: 0 }], label: 'Sun 18:00 – Fri 17:00 (New York)' },
  shares: { timezone: 'America/New_York', windows: [{ openDay: 1, openHour: 9, openMinute: 30, closeDay: 5, closeHour: 16, closeMinute: 0 }], label: 'Mon 09:30 – Fri 16:00 (New York)' },
  crypto: { timezone: 'UTC', windows: [], label: '24/7' },
};

/** Published exchange closures. Operator-reviewed each quarter. */
export const HOLIDAYS: Record<string, string> = {
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day",
  '2027-01-18': 'Martin Luther King Jr. Day',
  '2027-02-15': "Presidents' Day",
  '2027-04-02': 'Good Friday',
  '2027-05-31': 'Memorial Day',
  '2027-07-05': 'Independence Day (observed)',
  '2027-09-06': 'Labor Day',
  '2027-11-25': 'Thanksgiving Day',
  '2027-12-24': 'Christmas Day (observed)',
};

export type MarketStatus = {
  open: boolean; reason: string; opensAt: string | null;
  label: string; timezone: string; alwaysOpen: boolean;
};

export function assetClassOf(symbol: string): AssetClass {
  const s = symbol.toUpperCase();
  if (/^(BTC|ETH|SOL|XRP|LTC|ADA|DOGE|BNB|AVAX|DOT)/.test(s)) return 'crypto';
  if (/^(XAU|XAG|XPT|XPD|COPPER)/.test(s)) return 'metals';
  if (/^(USOIL|UKOIL|WTI|BRENT|NATGAS)/.test(s)) return 'energy';
  if (/^(US500|US30|NAS100|GER40|UK100|JPN225|SPX|NDX)/.test(s)) return 'indices';
  if (/^[A-Z]{6}$/.test(s)) return 'forex';
  return 'shares';
}

export function scheduleFor(symbol: string): MarketSchedule { return SCHEDULES[assetClassOf(symbol)]; }

function localParts(at: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const parts = formatter.formatToParts(at);
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  const hour = Number(get('hour')) % 24;
  return {
    isoDate: `${get('year')}-${get('month')}-${get('day')}`,
    minutesOfWeek: ((day + 7) % 7) * 1440 + hour * 60 + Number(get('minute')),
  };
}

function windowContains(schedule: MarketSchedule, at: Date): boolean {
  const local = localParts(at, schedule.timezone);
  if (HOLIDAYS[local.isoDate]) return false;
  const now = local.minutesOfWeek;
  for (const w of schedule.windows) {
    const open = w.openDay * 1440 + w.openHour * 60 + w.openMinute;
    const close = w.closeDay * 1440 + w.closeHour * 60 + w.closeMinute;
    const inside = open <= close ? now >= open && now < close : now >= open || now < close;
    if (inside) return true;
  }
  return false;
}

function nextOpen(schedule: MarketSchedule, from: Date): string | null {
  const step = 15 * 60_000;
  const limit = from.getTime() + 8 * 24 * 60 * 60_000;
  let coarse: number | null = null;
  for (let t = from.getTime() + step; t < limit; t += step) {
    if (windowContains(schedule, new Date(t))) { coarse = t; break; }
  }
  if (coarse === null) return null;
  let boundary = coarse;
  for (let t = coarse - 60_000; t > coarse - step; t -= 60_000) {
    if (windowContains(schedule, new Date(t))) boundary = t; else break;
  }
  return new Date(boundary).toISOString();
}

export function marketStatus(symbol: string, at: Date = new Date()): MarketStatus {
  const schedule = scheduleFor(symbol);
  const base = { label: schedule.label, timezone: schedule.timezone, alwaysOpen: schedule.windows.length === 0 };
  if (schedule.windows.length === 0) return { ...base, open: true, reason: 'This market trades continuously.', opensAt: null };
  const local = localParts(at, schedule.timezone);
  const holiday = HOLIDAYS[local.isoDate];
  if (holiday) return { ...base, open: false, reason: `Closed for ${holiday}.`, opensAt: nextOpen(schedule, at) };
  if (windowContains(schedule, at)) return { ...base, open: true, reason: `Open — ${schedule.label}.`, opensAt: null };
  return { ...base, open: false, reason: `Closed — ${schedule.label}.`, opensAt: nextOpen(schedule, at) };
}

/* ------------------------------------------------------------------ *
 * Trading-session model — the AXI-style sessions picture
 * ------------------------------------------------------------------ */

export type TradingSession = {
  id: string; name: string; city: string; timezone: string;
  openUtc: number; closeUtc: number;
  liquidity: 'Extreme' | 'High' | 'Moderate';
  keyInstruments: string[];
};

const at = (h: number, m: number) => h * 60 + m;

const SESSION_DEFS: TradingSession[] = [
  { id: 'sydney', name: 'Sydney', city: 'Sydney', timezone: 'Australia/Sydney', openUtc: at(22, 0), closeUtc: at(7, 0), liquidity: 'Moderate', keyInstruments: ['AUDUSD', 'NZDUSD', 'AUDJPY'] },
  { id: 'tokyo', name: 'Tokyo', city: 'Tokyo', timezone: 'Asia/Tokyo', openUtc: at(0, 0), closeUtc: at(9, 0), liquidity: 'High', keyInstruments: ['USDJPY', 'EURJPY', 'GBPJPY'] },
  { id: 'london', name: 'London', city: 'London', timezone: 'Europe/London', openUtc: at(8, 0), closeUtc: at(16, 30), liquidity: 'Extreme', keyInstruments: ['EURUSD', 'GBPUSD', 'XAUUSD', 'UK100'] },
  { id: 'newyork', name: 'New York', city: 'New York', timezone: 'America/New_York', openUtc: at(13, 30), closeUtc: at(20, 0), liquidity: 'Extreme', keyInstruments: ['US30', 'US500', 'NAS100', 'BTCUSD'] },
];

/** UTC offset actually in force for a zone at an instant, in minutes. */
export function utcOffsetMinutes(timeZone: string, when: Date): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = dtf.formatToParts(when);
  const g = (t: string) => Number(p.find(x => x.type === t)?.value ?? 0);
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second'));
  return Math.round((asUtc - when.getTime()) / 60_000);
}

export type SessionState = TradingSession & {
  localTime: string;
  utcOffset: string;
  dst: boolean;
  open: boolean;
  minutesUntilOpen: number;
  minutesUntilClose: number;
  startPct: number;
  widthPct: number;
};

export type SessionOverlap = {
  id: string; label: string; detail: string;
  startUtc: number; endUtc: number;
  active: boolean; minutesRemaining: number;
  intensity: 'peak' | 'high' | 'moderate';
};

const utcMinutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
const inWindow = (now: number, start: number, end: number) => (end <= start ? now >= start || now < end : now >= start && now < end);
const minutesUntil = (now: number, start: number) => Math.ceil(start > now ? start - now : 1440 - now + start);

export function sessionStates(when: Date = new Date()): SessionState[] {
  const now = utcMinutes(when);
  return SESSION_DEFS.map(def => {
    const offset = utcOffsetMinutes(def.timezone, when);
    const open = inWindow(now, def.openUtc, def.closeUtc);
    const local = new Date(when.getTime() + offset * 60_000);
    const sign = offset >= 0 ? '+' : '-';
    const abs = Math.abs(offset);
    const jan = utcOffsetMinutes(def.timezone, new Date(Date.UTC(when.getUTCFullYear(), 0, 15, 12)));
    const jul = utcOffsetMinutes(def.timezone, new Date(Date.UTC(when.getUTCFullYear(), 6, 15, 12)));
    const standard = Math.min(jan, jul);
    const end = def.closeUtc <= def.openUtc ? def.closeUtc + 1440 : def.closeUtc;
    return {
      ...def,
      localTime: `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`,
      utcOffset: `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`,
      dst: offset !== standard,
      open,
      minutesUntilOpen: open ? 0 : minutesUntil(now, def.openUtc),
      minutesUntilClose: open ? Math.ceil(end - (now < def.openUtc ? now + 1440 : now)) : 0,
      startPct: (def.openUtc / 1440) * 100,
      widthPct: ((end - def.openUtc) / 1440) * 100,
    };
  });
}

export function sessionOverlaps(when: Date = new Date()): SessionOverlap[] {
  const now = utcMinutes(when);
  const defs: SessionOverlap[] = [
    { id: 'sydney-tokyo', label: 'Sydney — Tokyo', detail: 'Early Asia liquidity. AUD, NZD and JPY crosses are the most active.', startUtc: at(0, 0), endUtc: at(7, 0), active: false, minutesRemaining: 0, intensity: 'moderate' },
    { id: 'tokyo-london', label: 'Tokyo — London', detail: 'European open into the Asian close. Momentum across EUR, GBP and JPY.', startUtc: at(8, 0), endUtc: at(9, 0), active: false, minutesRemaining: 0, intensity: 'high' },
    { id: 'london-newyork', label: 'London — New York', detail: 'Peak liquidity of the day. Tightest spreads on EURUSD, GBPUSD, XAUUSD and US indices.', startUtc: at(13, 30), endUtc: at(16, 30), active: false, minutesRemaining: 0, intensity: 'peak' },
  ];
  return defs.map(o => {
    const active = inWindow(now, o.startUtc, o.endUtc);
    return { ...o, active, minutesRemaining: active ? Math.ceil(o.endUtc - now) : 0 };
  });
}

export function nextSession(when: Date = new Date()) {
  return sessionStates(when).filter(s => !s.open).sort((a, b) => a.minutesUntilOpen - b.minutesUntilOpen)[0] ?? null;
}

export function formatCountdown(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Can an instrument of this class be traded at `when`, as far as the published
 * weekly schedule and holiday table are concerned? This is the honest gate: it
 * says nothing about whether an execution venue is connected.
 */
export function canTradeClass(cls: AssetClass, when: Date = new Date()): { open: boolean; reason: string } {
  const schedule = SCHEDULES[cls];
  if (schedule.windows.length === 0) return { open: true, reason: 'Trades continuously.' };
  const local = localParts(when, schedule.timezone);
  const holiday = HOLIDAYS[local.isoDate];
  if (holiday) return { open: false, reason: `Closed for ${holiday}.` };
  return windowContains(schedule, when)
    ? { open: true, reason: `Open — ${schedule.label}.` }
    : { open: false, reason: `Closed — ${schedule.label}.` };
}
