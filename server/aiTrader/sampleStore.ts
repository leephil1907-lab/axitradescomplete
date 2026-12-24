import type { SignalSample } from './signalEngine';

/**
 * Dense in-memory price-sample store for the Axi AI Trader signal engine.
 *
 * The internal trading bot's sample store is deliberately sparse (one
 * observation per scheduler pass). The AI Trader strategies need much denser
 * history — a 200-period EMA at the 2-second quote cadence needs ~400
 * samples — so root server.ts feeds every live quote tick through here via
 * `observeAiTraderSample` (inside `recordObservedMarketHistory`).
 *
 * Honesty rules, mirroring MARKET_HISTORY:
 *  - only real, positive prints are stored;
 *  - an unchanged price does not create a new sample (so a frozen
 *    closed-market quote produces no samples and the cycle's freshness
 *    check correctly blocks signals);
 *  - a timestamp collision updates the existing observation in place.
 *
 * The store is process-local by design (Stage 3 runs in-process; see
 * docs/AI-TRADER.md). It is injectable via control-plane deps for tests.
 */

export const AI_TRADER_SAMPLE_WINDOW_MS = 45 * 60 * 1000;
export const AI_TRADER_MAX_SAMPLES_PER_SYMBOL = 1500;

export interface AiTraderSampleStore {
  observe(symbol: string, price: number, ts: number): boolean;
  samplesFor(symbol: string, opts?: { nowMs?: number; windowMs?: number }): SignalSample[];
  latest(symbol: string): SignalSample | null;
  symbols(): string[];
  clear(): void;
}

export interface AiTraderSampleStoreOptions {
  windowMs?: number;
  maxSamplesPerSymbol?: number;
}

export function createAiTraderSampleStore(options: AiTraderSampleStoreOptions = {}): AiTraderSampleStore {
  const windowMs = Math.max(60_000, Math.floor(options.windowMs ?? AI_TRADER_SAMPLE_WINDOW_MS));
  const maxSamples = Math.max(2, Math.floor(options.maxSamplesPerSymbol ?? AI_TRADER_MAX_SAMPLES_PER_SYMBOL));
  const bySymbol = new Map<string, SignalSample[]>();

  function trim(samples: SignalSample[], nowTs: number): void {
    const cutoff = nowTs - windowMs;
    let drop = 0;
    while (drop < samples.length && samples[drop]!.ts < cutoff) drop += 1;
    if (drop > 0) samples.splice(0, drop);
    if (samples.length > maxSamples) samples.splice(0, samples.length - maxSamples);
  }

  return {
    observe(symbol, price, ts) {
      const sym = String(symbol || '').trim().toUpperCase();
      if (!sym || !Number.isFinite(price) || price <= 0 || !Number.isFinite(ts) || ts <= 0) return false;
      let samples = bySymbol.get(sym);
      if (!samples) {
        samples = [];
        bySymbol.set(sym, samples);
      }
      const last = samples[samples.length - 1];
      if (last && last.ts === ts) {
        last.price = price;
        return true;
      }
      if (last && last.ts > ts) return false; // out-of-order print; never rewrite history
      if (last && last.price === price) return false; // no new information
      samples.push({ ts, price });
      trim(samples, ts);
      return true;
    },

    samplesFor(symbol, opts = {}) {
      const sym = String(symbol || '').trim().toUpperCase();
      const samples = bySymbol.get(sym);
      if (!samples || !samples.length) return [];
      const nowMs = opts.nowMs ?? Date.now();
      const win = opts.windowMs ?? windowMs;
      const cutoff = nowMs - win;
      return samples.filter((s) => s.ts >= cutoff).map((s) => ({ ...s }));
    },

    latest(symbol) {
      const sym = String(symbol || '').trim().toUpperCase();
      const samples = bySymbol.get(sym);
      const last = samples?.[samples.length - 1];
      return last ? { ...last } : null;
    },

    symbols() {
      return [...bySymbol.keys()].filter((sym) => (bySymbol.get(sym)?.length || 0) > 0);
    },

    clear() {
      bySymbol.clear();
    },
  };
}

/** Process-wide store fed by the server.ts quote loop. */
export const defaultAiTraderSampleStore: AiTraderSampleStore = createAiTraderSampleStore();

export function observeAiTraderSample(symbol: string, price: number, ts: number): boolean {
  return defaultAiTraderSampleStore.observe(symbol, price, ts);
}
