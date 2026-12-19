import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LANGUAGE_OPTIONS, curatedTranslation, normalizeLanguage, type LanguageCode } from './languages';
import { extraCuratedTranslation } from './pageTranslations';
import PublicTranslationManager from './PublicTranslationManager';

export type TranslationScope = 'private' | 'public';

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  translate: (text: string) => Promise<string>;
  isRTL: boolean;
  translationScope: TranslationScope;
  setTranslationScope: (scope: TranslationScope) => void;
}

function domTranslationScope(): TranslationScope {
  return typeof document !== 'undefined' && document.documentElement.dataset.axiTranslationScope === 'public'
    ? 'public'
    : 'private';
}

const defaultContext: LanguageContextValue = {
  language: 'en',
  setLanguage: () => undefined,
  translate: async text => text,
  isRTL: false,
  translationScope: 'private',
  setTranslationScope: scope => {
    if (typeof document !== 'undefined') document.documentElement.dataset.axiTranslationScope = scope;
  },
};
const LanguageContext = createContext<LanguageContextValue>(defaultContext);

function initialLanguage(): LanguageCode {
  try {
    const saved = normalizeLanguage(localStorage.getItem('axi_language'));
    if (saved) return saved;
  } catch { /* storage may be disabled */ }
  if (typeof navigator !== 'undefined') {
    const browserLanguage = (navigator.languages && navigator.languages[0]) || navigator.language;
    return normalizeLanguage(browserLanguage) || 'en';
  }
  return 'en';
}

/**
 * Axi translations are shipped as local dictionaries. The browser never calls
 * a translation provider: public copy can use phrase-level dictionary matches,
 * while authenticated/private copy uses exact entries only so customer data
 * is never altered or sent outside the browser.
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);
  const [translationScope, setTranslationScopeState] = useState<TranslationScope>(domTranslationScope);

  const setLanguage = useCallback((next: LanguageCode) => {
    const normalized = normalizeLanguage(next);
    if (normalized) setLanguageState(normalized);
  }, []);

  const setTranslationScope = useCallback((next: TranslationScope) => {
    setTranslationScopeState(next);
    if (typeof document !== 'undefined') document.documentElement.dataset.axiTranslationScope = next;
  }, []);

  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      const next = domTranslationScope();
      setTranslationScopeState(current => current === next ? current : next);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-axi-translation-scope'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    }
    try { localStorage.setItem('axi_language', language); } catch { /* storage may be disabled */ }
  }, [language]);

  const translate = useCallback((text: string): Promise<string> => {
    const clean = text.trim();
    if (!clean || language === 'en') return Promise.resolve(text);
    const exact = curatedTranslation(clean, language);
    if (exact) return Promise.resolve(exact);
    if (translationScope === 'public') {
      return Promise.resolve(extraCuratedTranslation(clean, language) || text);
    }
    return Promise.resolve(text);
  }, [language, translationScope]);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    translate,
    isRTL: language === 'ar',
    translationScope,
    setTranslationScope,
  }), [language, setLanguage, translate, translationScope, setTranslationScope]);

  return (
    <LanguageContext.Provider value={value}>
      <PublicTranslationManager language={language} translate={translate} scope={translationScope} />
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

/** Translate local dictionary entries without changing React's DOM or input values. */
export function useLocalizedText(text: string): string {
  const { language, translationScope } = useLanguage();
  if (language === 'en') return text;
  const exact = curatedTranslation(text, language);
  if (exact) return exact;
  return translationScope === 'public' ? extraCuratedTranslation(text, language) || text : text;
}

export function T({ children }: { children: string }) {
  return <span data-axi-localized="true">{useLocalizedText(children)}</span>;
}

export function LanguageSelector({ className = '' }: { className?: string }) {
  const { language, setLanguage } = useLanguage();
  return (
    <select
      aria-label="Language"
      data-language-selector
      data-translate="no"
      translate="no"
      value={language}
      onChange={event => setLanguage(event.target.value as LanguageCode)}
      className={className}
    >
      {LANGUAGE_OPTIONS.map(option => (
        <option key={option.code} value={option.code}>{option.flag} {option.nativeLabel}</option>
      ))}
    </select>
  );
}
