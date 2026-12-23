import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { LanguageProvider } from '../i18n/LanguageContext';

const originalPath = window.location.pathname;

describe('failed session translation privacy', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    delete document.documentElement.dataset.axiTranslationScope;
    window.history.replaceState({}, '', originalPath);
  });

  it('keeps an unknown session private and sends no translation request', async () => {
    window.history.replaceState({}, '', '/');
    localStorage.setItem('axi_language', 'fr');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/api/auth/me')) return Promise.reject(new Error('Session service offline'));
      if (url.includes('/api/translate')) {
        return Promise.resolve(new Response(JSON.stringify({ translated: ['should not be requested'] }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    });

    render(<LanguageProvider><App /></LanguageProvider>);
    expect(await screen.findByText('Session unavailable')).toBeTruthy();
    await waitFor(() => expect(document.documentElement.dataset.axiTranslationScope).toBe('private'));
    expect(fetchMock.mock.calls.some(call => String(call[0]).includes('/api/translate'))).toBe(false);
    // Exact local dictionary entries remain translated in private scope; only phrase-level/public translation is blocked.
    expect(screen.getAllByText('Marchés').length).toBeGreaterThan(0);
  });
});
