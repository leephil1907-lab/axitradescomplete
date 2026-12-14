import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

    // 4. Market ribbon band with the snapshot header.
    expect(document.querySelector('.market-ribbon')).toBeTruthy();
    expect(screen.getByText('Market snapshot')).toBeTruthy();

    // 5. Reference product heading + Trustpilot rating block.
    // (Content-parity checks use container textContent: headings split text
    // across <em>/<span> children, which testing-library's default matcher
    // does not join.)
    const productsTitle = document.getElementById('products-title');
    expect(productsTitle?.textContent).toContain('CFDs, Crypto Perpetuals and Spot Trading.');
    const intro = document.querySelector('.reference-intro');
    expect(intro?.textContent).toContain('4.1');
    expect(intro?.textContent).toContain('8,540 reviews');
    const trustpilot = document.querySelector('a[href*="trustpilot.com/review/axi.com"]');
    expect(trustpilot).toBeTruthy();

    // 6. Metrics row uses the reference figures.
    const metrics = document.querySelector('.reference-metrics');
    expect(metrics?.textContent).toContain('29ms');
    expect(metrics?.textContent).toContain('20+');
    expect(metrics?.textContent).toContain('100+');
    expect(metrics?.textContent).toContain('50+');

    // 7. Footer carries the CFD risk disclaimer.
    const footer = document.querySelector('footer');
    expect(footer).toBeTruthy();
    expect(text(footer)).toContain('CFDs are complex instruments');
    expect(text(footer)).toContain('Over-the-counter');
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

  it('routes the Open Account CTA to the standalone country-first signup page', async () => {
    render(<App />);
    const ctaButtons = screen.getAllByRole('button', { name: /Open account/i });
    fireEvent.click(ctaButtons[0]);
    await waitFor(() => expect(window.location.pathname).toBe('/signup'));
    expect(screen.getByRole('heading', { name: 'Create your account in minutes.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Country of residence' })).toBeTruthy();
    expect(document.querySelector('dialog.reference-signup')).toBeNull();
  });
});
