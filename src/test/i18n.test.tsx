import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LanguageProvider, LanguageSelector, T } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, normalizeLanguage } from '../i18n/languages';

function renderLanguageApp() {
  return render(
    <LanguageProvider>
      <LanguageSelector />
      <T>Markets</T>
      <T>Remote navigation phrase</T>
    </LanguageProvider>,
  );
}

describe('non-Google application translation', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    vi.restoreAllMocks();
  });

  it('offers English plus eight translated languages and normalizes Chinese aliases', () => {
    expect(LANGUAGE_OPTIONS.map(option => option.code)).toEqual(['en', 'fr', 'es', 'de', 'it', 'pt', 'ar', 'zh-CN', 'ja']);
    expect(normalizeLanguage('zh')).toBe('zh-CN');
    expect(normalizeLanguage('not-a-language')).toBeUndefined();
  });

  it('uses curated translations immediately and persists the selected language', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderLanguageApp();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'fr' } });
    expect(await screen.findByText('Marchés')).toBeTruthy();
    expect(localStorage.getItem('axi_language')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');
    // The curated phrase must not depend on a third-party request.
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('/api/translate'), expect.objectContaining({
      body: expect.stringContaining('Markets'),
    }));
  });

  it('batches longer public UI copy through the server and caches it', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, translated: ['Phrase de navigation distante'] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderLanguageApp();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'es' } });
    expect(await screen.findByText('Phrase de navigation distante')).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const request = fetchMock.mock.calls[0];
    expect(request[0]).toBe('/api/translate');
    expect(JSON.parse(request[1].body)).toEqual({ to: 'es', texts: ['Remote navigation phrase'] });
  });

  it('switches Arabic to RTL and keeps English when the provider fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }));
    renderLanguageApp();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'ar' } });
    expect(await screen.findByText('الأسواق')).toBeTruthy();
    expect(document.documentElement.dir).toBe('rtl');
    expect(await screen.findByText('Remote navigation phrase')).toBeTruthy();
  });
});
