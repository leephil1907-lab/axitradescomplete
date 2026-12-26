import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import LegalView from '../components/LegalView';

const showToast = vi.fn();

// The sign-up agreement page presents six documents: the Client Agreement,
// Product Schedule, Axi Select Terms and Cryptoasset Product Information,
// alongside the Privacy Policy (privacy notice) and Terms & Conditions.
// Each must open on its own hash route in the Legal hub.
const CASES: [string, string, string][] = [
  ['#client-agreement', 'Client Agreement', 'Risk warning'],
  ['#product-schedule', 'Product Schedule', 'Liquidation level'],
  ['#axi-select-terms', 'Axi Select Terms', 'Edge Score'],
  ['#cryptoasset-information', 'Cryptoasset Product Information', 'Forks and airdrops'],
  ['#privacy-policy', 'Privacy Policy', 'Who this policy covers'],
  ['#terms-and-conditions', 'Terms & Conditions', 'Acceptance and scope'],
];

describe('Legal document set', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', '/');
  });

  for (const [hash, title, heading] of CASES) {
    it(`opens ${title} at ${hash}`, () => {
      window.history.replaceState({}, '', '/legal' + hash);
      render(<LegalView showToast={showToast} />);
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
      expect(document.body.textContent).toContain(heading);
    });
  }

  it('lists all six documents in the sidebar', () => {
    window.history.replaceState({}, '', '/legal#client-agreement');
    render(<LegalView showToast={showToast} />);
    for (const [, title] of CASES) {
      expect(screen.getByRole('button', { name: new RegExp(title) })).toBeTruthy();
    }
  });

  it('defaults to the Terms & Conditions without a document hash', () => {
    window.history.replaceState({}, '', '/legal');
    render(<LegalView showToast={showToast} />);
    expect(screen.getByRole('heading', { name: 'Terms & Conditions' })).toBeTruthy();
  });
});
