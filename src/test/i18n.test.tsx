import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LanguageProvider, LanguageSelector, T, useLanguage, useLocalizedText } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, curatedTranslation, normalizeLanguage } from '../i18n/languages';

function renderLanguageApp() {
  // These tests exercise the confirmed signed-out public scope explicitly.
  document.documentElement.dataset.axiTranslationScope = 'public';
  return render(
    <LanguageProvider>
      <LanguageSelector />
      <T>Markets</T>
      <T>Remote navigation phrase</T>
    </LanguageProvider>,
  );
}

function LocalizedValue() {
  return <span>{useLocalizedText('Remote navigation phrase')}</span>;
}

function PublicScopeButton() {
  const { setTranslationScope } = useLanguage();
  return <button onClick={() => setTranslationScope('public')}>Enter public scope</button>;
}

describe('non-Google application translation', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    delete document.documentElement.dataset.axiTranslationScope;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    delete document.documentElement.dataset.axiTranslationScope;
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


  it('provides offline page labels in all eight non-English site languages', () => {
    const labels = ['Trading workspace', 'Account balance', 'Deposits and Withdrawals', 'Open positions'];
    for (const language of ['fr', 'es', 'de', 'it', 'pt', 'ar', 'zh-CN', 'ja'] as const) {
      for (const label of labels) {
        expect(curatedTranslation(label, language), language + ': ' + label).toBeTruthy();
      }
    }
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

  it('translates eligible public copy without sending private or form values', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => ({
      ok: true,
      json: async () => ({ translated: JSON.parse(init.body).texts.map((text: string) => `FR:${text}`) }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <LanguageSelector />
        <div>
          <h1>Public headline</h1>
          <form>
            <label>Account email</label>
            <input aria-label="Private value" defaultValue="Private account number" />
          </form>
          <div data-translate="no">Private label</div>
          <div data-axi-private>Private transaction</div>
        </div>
      </LanguageProvider>,
    );
    expect(await screen.findByText('FR:Public headline')).toBeTruthy();
    expect(await screen.findByText('FR:Account email')).toBeTruthy();
    const bodies = fetchMock.mock.calls.map(call => String(call[1]?.body || ''));
    expect(bodies.join(' ')).not.toMatch(/Private account number|Private label|Private transaction/);
    expect(screen.getByDisplayValue('Private account number')).toBeTruthy();
  });

  it('does not run the public DOM translator in an authenticated scope', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'private';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<LanguageProvider><div>Private account headline</div></LanguageProvider>);
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Private account headline')).toBeTruthy();
  });

  it('reuses cached public translations when React replaces a text node', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translated: ['Titre public'] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(
      <LanguageProvider><p key="first">Public headline</p></LanguageProvider>,
    );
    expect(await screen.findByText('Titre public')).toBeTruthy();
    rerender(<LanguageProvider><p key="second">Public headline</p></LanguageProvider>);
    expect(await screen.findByText('Titre public')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('restores and reapplies public copy without sending private content', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translated: ['Titre public'] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<LanguageProvider><p>Public headline</p></LanguageProvider>);
    expect(await screen.findByText('Titre public')).toBeTruthy();
    document.documentElement.dataset.axiTranslationScope = 'private';
    await waitFor(() => expect(screen.getByText('Public headline')).toBeTruthy());
    document.documentElement.dataset.axiTranslationScope = 'public';
    expect(await screen.findByText('Titre public')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('restores original public copy when English is selected again', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translated: ['Titre public'] }),
    }));
    render(
      <LanguageProvider>
        <LanguageSelector />
        <p>Public headline</p>
      </LanguageProvider>,
    );
    expect(await screen.findByText('Titre public')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'en' } });
    expect(await screen.findByText('Public headline')).toBeTruthy();
  });

  it('keeps T and useLocalizedText English in private scope, then translates after public confirmation', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'private';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ translated: ['Phrase publique'] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <T>Remote navigation phrase</T>
        <LocalizedValue />
        <PublicScopeButton />
      </LanguageProvider>,
    );
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(screen.getAllByText('Remote navigation phrase')).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Enter public scope' }));
    expect(await screen.findAllByText('Phrase publique')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ to: 'fr', texts: ['Remote navigation phrase'] });
  });
  it('translates curated interface labels locally in authenticated pages without sending customer data', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'private';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<LanguageProvider><div>Markets</div><div>Account balance</div></LanguageProvider>);
    expect(await screen.findByText('Marchés')).toBeTruthy();
    expect(await screen.findByText('Solde du compte')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('translates more than the first 120 visible text nodes on long public pages', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => ({
      ok: true,
      json: async () => ({ translated: JSON.parse(init.body).texts.map((text: string) => 'FR:' + text) }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <div>{Array.from({ length: 150 }, (_, index) => <p key={index}>Public section item {index}</p>)}</div>
      </LanguageProvider>,
    );
    expect(await screen.findByText('FR:Public section item 149', {}, { timeout: 10000 })).toBeTruthy();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
  });


  it('splits long page paragraphs into provider-safe translation chunks', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => ({
      ok: true,
      json: async () => ({ translated: JSON.parse(init.body).texts.map((text: string) => 'FR:' + text) }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const longCopy = Array.from({ length: 30 }, (_, index) => 'Public section sentence number ' + index + '.').join(' ');
    render(<LanguageProvider><p>{longCopy}</p></LanguageProvider>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const sentTexts = fetchMock.mock.calls.flatMap(call => JSON.parse(call[1].body).texts);
    expect(sentTexts.length).toBeGreaterThan(1);
    expect(sentTexts.every((text: string) => text.length <= 400)).toBe(true);
  });

  it('translates form placeholders and accessible labels without touching entered values', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => ({
      ok: true,
      json: async () => ({ translated: JSON.parse(init.body).texts.map((text: string) => 'FR:' + text) }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <input placeholder="Search markets" aria-label="Market search" defaultValue="EURUSD" />
      </LanguageProvider>,
    );
    await waitFor(() => expect(screen.getByPlaceholderText('FR:Search markets')).toBeTruthy());
    expect(screen.getByDisplayValue('EURUSD')).toBeTruthy();
    expect(fetchMock.mock.calls.map(call => String(call[1]?.body || '')).join(' ')).not.toContain('EURUSD');
  });

});