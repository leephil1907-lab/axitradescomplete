import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App';

const text = (el: Element | null) => el?.textContent ?? '';

describe('Axi homepage (reference-matched)', () => {
  it('renders the reference landing page without runtime errors', () => {
    render(<App />);

    // 1. Risk disclaimer strip pinned above the header.
    const risk = document.querySelector('.site-risk-strip');
    expect(risk).toBeTruthy();
    expect(text(risk)).toContain('Over-the-counter derivatives');

    // 2. Sticky header with the white lowercase wordmark + Open account CTA.
    expect(document.querySelector('.site-header svg[aria-label="Axi"]')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Open account/i }).length).toBeGreaterThan(0);

    // 3. Hero: mono kicker + light-weight sentence-case headline.
    expect(screen.getByText(/Your edge in the markets/)).toBeTruthy();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect((h1.textContent ?? '').replace(/\s+/g, ' ')).toContain(
      'Tight spreads. Real prices. Unmatched execution.'
    );

    // 4. Market ribbon band with the snapshot header. The decorative US500
    // card must use the feed too, never a remembered/sample price.
    expect(document.querySelector('.market-ribbon')).toBeTruthy();
    expect(screen.getByText('Market snapshot')).toBeTruthy();
    const ticker = document.querySelector('.reference-ticker-card');
    expect(ticker?.textContent).not.toContain('$25,238.6');
    expect(ticker?.textContent).toContain('—');

    // 5. Reference product heading + Trustpilot rating block.
    // (Content-parity checks use container textContent: headings split text
    // across <em>/<span> children, which testing-library's default matcher
    // does not join.)
    const productsTitle = document.getElementById('products-title');
    expect(productsTitle?.textContent).toContain('Explore CFDs, crypto perpetuals and spot markets.');
    const intro = document.querySelector('.reference-intro');
    // Trustpilot badge links to AxiTrades' own profile. The site must never
    // present another company's (axi.com's) rating/reviews as its own, and
    // must not invent a numeric rating or review count.
    expect(intro?.textContent).not.toContain('8,540 reviews');
    expect(document.querySelector('a[href*="trustpilot.com/review/axi.com"]')).toBeNull();
    expect(document.querySelector('a[href*="trustpilot.com/review/axitrades.com"]')).toBeTruthy();

    // 6. Metrics row uses the reference figures.
    const metrics = document.querySelector('.reference-metrics');
    expect(metrics?.textContent).toContain('29ms');
    expect(metrics?.textContent).toContain('20+');
    expect(metrics?.textContent).toContain('100+');
    expect(metrics?.textContent).toContain('50+');

    // 7. Footer carries the CFD risk disclaimer.
    const footer = document.querySelector('footer');
    expect(footer).toBeTruthy();
    // Risk disclosure remains visible, without implying that all entities
    // share the same regulatory protections.
    expect(text(footer)).toContain('Over-the-counter derivatives are complex instruments');
    expect(text(footer)).toContain('AxiTrader LLC');
    expect(text(footer)).toContain('execution only basis');
    expect(text(footer)).toContain('Axi is an international group operating through separate legal entities');
    expect(text(footer)).not.toContain('Financial Commission');
  });

  it('switches platform tabs', () => {
    render(<App />);
    // Tab buttons carry an aria-hidden "0N" index span, so match on textContent.
    const tab = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('04')
    );
    expect(tab).toBeTruthy();
    fireEvent.click(tab!);
    expect(tab!.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens the signup dialog from the header CTA', () => {
    render(<App />);
    const ctaButtons = screen.getAllByRole('button', { name: /Open account/i });
    fireEvent.click(ctaButtons[0]);
    const dialog = document.querySelector('dialog.reference-signup');
    expect(dialog).toBeTruthy();
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(text(dialog)).toContain('Create your account in minutes');
  });
});
