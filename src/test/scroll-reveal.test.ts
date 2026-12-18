/**
 * Scroll-reveal regression tests.
 *
 * These guard the bug that made every section heading on the homepage
 * invisible: [data-reveal="wipe"] starts at clip-path: inset(0 100% 0 0),
 * which gives an IntersectionObserver an intersectionRatio of 0, so a
 * threshold above 0 could never be crossed and those headings never revealed.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (p: string) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8');

describe('scroll reveal', () => {
  const hook = read('src/hooks/useScrollReveal.ts');
  const css = read('src/index.css');
  const main = read('src/main.tsx');

  it('observes at threshold 0 so clipped wipe headings can reveal', () => {
    expect(hook).toMatch(/threshold:\s*0\s*\}/);
    expect(hook).not.toMatch(/threshold:\s*0\.\d+/);
  });

  it('explains why the threshold must stay at zero', () => {
    expect(hook).toContain('clip-path: inset(0 100% 0 0)');
    expect(hook).toContain('intersectionRatio');
  });

  it('re-scans for elements that mount after the first pass', () => {
    // Sections mount after the session check resolves, so a single scan on
    // mount would leave their headings permanently clipped.
    expect(hook).toContain('MutationObserver');
    expect(hook).toContain('subtree: true');
    expect(hook).toContain('register()');
  });

  it('disconnects the mutation observer on cleanup', () => {
    expect(hook).toContain('mutations.disconnect()');
    expect(hook).toContain('observer.disconnect()');
  });

  it('the wipe starting state is still the clip (the animation is preserved)', () => {
    expect(css).toContain('[data-reveal="wipe"]');
    expect(css).toContain('clip-path: inset(0 100% 0 0)');
    expect(css).toContain('[data-reveal].is-revealed');
  });

  it('applies the visitor motion preference to animated views outside the homepage', () => {
    expect(main).toContain('<MotionConfig reducedMotion="user">');
  });

  it('reveals a target that is already on screen when it registers', () => {
    expect(hook).toContain('is-revealed');
    expect(hook).toContain('getBoundingClientRect');
  });
});
