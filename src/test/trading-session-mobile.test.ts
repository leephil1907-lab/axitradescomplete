import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * On phones the trading page's session chrome used to be forced compact:
 * the sticky Trading Session Navigation bar squeezed Menu + Global Sessions
 * + the account pill into one row (and its action row used justify-end with
 * overflow-x-auto, clipping the first buttons), while the Global Sessions
 * panel kept its desktop side-by-side rows and tiny touch targets.
 *
 * These pin the mobile fixes: the bar is sticky only from md up, controls
 * wrap with 40px targets, the action row scrolls from the left edge, and
 * session rows stack (name on its own line, clock beneath) under 640px.
 */

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('trading session navigation bar on mobile', () => {
  const markets = read('src/components/MarketsView.tsx');

  it('is not sticky on phones (sticky only from md up)', () => {
    expect(markets).toContain('md:sticky md:top-0 z-20');
    expect(markets).not.toContain('bg-[#f4f3ef] sticky top-0');
  });

  it('wraps the Menu / Global Sessions / account controls instead of squeezing them into one row', () => {
    expect(markets).toContain('flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto md:flex-nowrap');
    expect(markets).toContain('flex flex-wrap items-center gap-2 ml-auto md:ml-0');
  });

  it('gives the session controls 40px touch targets', () => {
    expect(markets).toContain('flex min-h-10 items-center gap-2 bg-[#131316]');
    expect(markets).toContain('flex min-h-10 items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-[13px] font-black');
    expect(markets).toContain('flex min-h-10 items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-black');
  });

  it('scrolls the action row from the left edge instead of clipping with justify-end', () => {
    expect(markets).toContain('justify-start md:justify-end overflow-x-auto');
    expect(markets).not.toContain(' justify-end overflow-x-auto');
    expect(markets).toContain('flex min-h-10 shrink-0 items-center gap-1.5 bg-[#E4002E]');
    expect(markets).toContain('flex min-h-10 shrink-0 items-center gap-1.5 bg-white hover:bg-red-50');
  });

  it('lets the markets list flow with the page on mobile instead of a nested 620px scroll box', () => {
    expect(markets).toContain('className="lg:max-h-[620px] lg:overflow-y-auto"');
    expect(markets).not.toContain('className="max-h-[620px] overflow-y-auto"');
  });
});

describe('global market sessions panel on mobile', () => {
  const panel = read('src/components/MarketSessionsPanel.tsx');
  const css = read('src/index.css');

  it('stacks session rows under 640px: clock/state drop beneath the name at full width', () => {
    expect(css).toContain('@media (max-width: 639px)');
    expect(css).toContain('grid-template-columns: auto minmax(0, 1fr);');
    expect(css).toContain('.term-session-time {\n    grid-column: 2;');
    expect(css).toContain('.term-session-name { font-size: 1rem; }');
  });

  it('drops timeline segment labels on very narrow screens instead of truncating them', () => {
    expect(css).toContain('@media (max-width: 420px)');
    expect(css).toContain('.term-timeline-name { display: none; }');
  });

  it('gives the timeline a taller mobile bar', () => {
    expect(panel).toContain('className="relative h-12 sm:h-10"');
  });

  it('uses comfortable touch targets for search, filters, trade/bot and pagination', () => {
    expect(panel).toContain('flex min-h-11 items-center gap-2 rounded-lg border px-3.5 py-2.5');
    expect(panel).toContain('text-base outline-none sm:text-sm');
    expect(panel).toContain('min-h-9 whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px]');
    expect(panel).toContain('inline-flex min-h-9 items-center rounded-lg px-3 py-2 text-xs font-bold');
    expect(panel).toContain('inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border p-2.5');
  });

  it('pads directory rows more generously on mobile while keeping the desktop density', () => {
    expect(panel).toContain('border-t px-3.5 py-3.5');
    expect(panel).toContain('lg:px-3 lg:py-2.5');
  });
});
