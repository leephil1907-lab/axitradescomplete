import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LanguageProvider, LanguageSelector, T, useLanguage, useLocalizedText } from '../i18n/LanguageContext';
import { LANGUAGE_OPTIONS, curatedTranslation, normalizeLanguage } from '../i18n/languages';

function renderLanguageApp() {
  document.documentElement.dataset.axiTranslationScope = 'public';
  return render(
    <LanguageProvider>
      <LanguageSelector />
      <T>Markets</T>
      <T>Unknown phrase stays English</T>
    </LanguageProvider>,
  );
}

function LocalizedValue() {
  return <span>{useLocalizedText('Explore Deposits and Withdrawals today.')}</span>;
}

function PublicScopeButton() {
  const { setTranslationScope } = useLanguage();
  return <button onClick={() => setTranslationScope('public')}>Enter public scope</button>;
}

describe('offline Axi site translations', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
    delete document.documentElement.dataset.axiTranslationScope;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.axiTranslationScope;
  });

  it('offers English plus eight translated languages and normalizes Chinese aliases', () => {
    expect(LANGUAGE_OPTIONS.map(option => option.code)).toEqual(['en', 'fr', 'es', 'de', 'it', 'pt', 'ar', 'zh-CN', 'ja']);
    expect(normalizeLanguage('zh')).toBe('zh-CN');
    expect(normalizeLanguage('fr-FR')).toBe('fr');
    expect(normalizeLanguage('pt_BR')).toBe('pt');
    expect(normalizeLanguage('not-a-language')).toBeUndefined();
  });

  it('uses local translations immediately and persists the selected language', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderLanguageApp();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'fr' } });
    expect(await screen.findByText('Marchés')).toBeTruthy();
    expect(localStorage.getItem('axi_language')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('provides offline page labels in all eight non-English site languages', () => {
    const labels = ['Trading workspace', 'Account balance', 'Deposits and Withdrawals', 'Open positions'];
    for (const language of ['fr', 'es', 'de', 'it', 'pt', 'ar', 'zh-CN', 'ja'] as const) {
      for (const label of labels) {
        expect(curatedTranslation(label, language), language + ': ' + label).toBeTruthy();
      }
    }
  });

  it('translates longer public copy with local phrase dictionaries and no API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    localStorage.setItem('axi_language', 'es');
    document.documentElement.dataset.axiTranslationScope = 'public';
    render(<LanguageProvider><p>Explore Deposits and Withdrawals today.</p></LanguageProvider>);
    expect(await screen.findByText(/Depósitos y retiros/)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('switches Arabic to RTL and keeps unknown phrases in English', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderLanguageApp();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'ar' } });
    expect(await screen.findByText('الأسواق')).toBeTruthy();
    expect(document.documentElement.dir).toBe('rtl');
    expect(await screen.findByText('Unknown phrase stays English')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('translates all visible public sections, including more than 120 text nodes', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <div>{Array.from({ length: 150 }, (_, index) => <p key={index}>Markets - section item {index}</p>)}</div>
      </LanguageProvider>,
    );
    expect(await screen.findByText('Marchés - section item 149')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses local phrase dictionaries on long page paragraphs', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const longCopy = Array.from({ length: 30 }, () => 'Deposits and Withdrawals.').join(' ');
    render(<LanguageProvider><p>{longCopy}</p></LanguageProvider>);
    expect(await screen.findByText(/Dépôts et retraits/)).toBeTruthy();
  });

  it('translates form placeholders and accessible labels without touching entered values', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <input placeholder="Search markets" aria-label="Market search" defaultValue="EURUSD" />
      </LanguageProvider>,
    );
    expect(await screen.findByPlaceholderText('Rechercher Marchés')).toBeTruthy();
    expect(screen.getByDisplayValue('EURUSD')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });


  it('translates static dropdown option labels without changing option values', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    render(
      <LanguageProvider>
        <select aria-label="Market filter">
          <option value="markets">Markets</option>
        </select>
      </LanguageProvider>,
    );
    expect(await screen.findByRole('option', { name: 'Marchés' })).toBeTruthy();
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('markets');
  });

  it('translates exact curated interface labels locally in authenticated pages without sending customer data', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'private';
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <LanguageProvider>
        <div>Markets</div>
        <div>Account balance</div>
        <div>Private account headline</div>
      </LanguageProvider>,
    );
    expect(await screen.findByText('Marchés')).toBeTruthy();
    expect(await screen.findByText('Solde du compte')).toBeTruthy();
    expect(screen.getByText('Private account headline')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('restores original copy when English is selected again', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'public';
    render(
      <LanguageProvider>
        <LanguageSelector />
        <p>Markets</p>
      </LanguageProvider>,
    );
    expect(await screen.findByText('Marchés')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'en' } });
    expect(await screen.findByText('Markets')).toBeTruthy();
  });

  it('keeps private content exact-match only while public copy can use phrase matching', async () => {
    localStorage.setItem('axi_language', 'fr');
    document.documentElement.dataset.axiTranslationScope = 'private';
    render(
      <LanguageProvider>
        <T>Markets</T>
        <LocalizedValue />
        <PublicScopeButton />
      </LanguageProvider>,
    );
    expect(await screen.findByText('Marchés')).toBeTruthy();
    expect(screen.getByText('Explore Deposits and Withdrawals today.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enter public scope' }));
    expect(await screen.findByText(/Dépôts et retraits/)).toBeTruthy();
  });
});
