import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS, curatedTranslation, normalizeLanguage, type LanguageCode } from './languages';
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
    // App can also be rendered without a provider in isolated tests/stories.
    if (typeof document !== 'undefined') document.documentElement.dataset.axiTranslationScope = scope;
  },
};
const LanguageContext = createContext<LanguageContextValue>(defaultContext);

interface PendingTranslation {
  text: string;
  language: LanguageCode;
  resolve: (value: string) => void;
}

function initialLanguage(): LanguageCode {
  try {
    return normalizeLanguage(localStorage.getItem('axi_language')) || 'en';
  } catch {
    return 'en';
  }
}

/**
 * Language is React state for components that opt in with <T> or
 * useLocalizedText. Remote translation is available only in a confirmed
 * signed-out public scope; private and unknown-session scopes stay English.
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);
  const [translationScope, setTranslationScopeState] = useState<TranslationScope>(domTranslationScope);
  const scopeRef = useRef<TranslationScope>(translationScope);
  scopeRef.current = translationScope;
  const cacheRef = useRef(new Map<string, string>());
  const pendingRef = useRef<PendingTranslation[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  const setLanguage = useCallback((next: LanguageCode) => {
    const normalized = normalizeLanguage(next);
    if (normalized) setLanguageState(normalized);
  }, []);

  const setTranslationScope = useCallback((next: TranslationScope) => {
    setTranslationScopeState(next);
    if (typeof document !== 'undefined') document.documentElement.dataset.axiTranslationScope = next;
  }, []);

  // Keep the DOM attribute as a compatibility/restoration signal, but mirror it
  // into React state so opt-in hooks also react to session-scope transitions.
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

  const flush = useCallback(async () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const batch = pendingRef.current.splice(0, 30);
    if (!batch.length) return;
    // A scope transition while a batch was queued must not send newly private
    // copy. The hooks' active flags also prevent stale responses being shown.
    if (scopeRef.current !== 'public' || domTranslationScope() !== 'public') {
      for (const entry of [...batch, ...pendingRef.current.splice(0)]) entry.resolve(entry.text);
      return;
    }
    const groups = new Map<LanguageCode, PendingTranslation[]>();
    for (const item of batch) {
      const group = groups.get(item.language) || [];
      group.push(item);
      groups.set(item.language, group);
    }

    await Promise.all([...groups.entries()].map(async ([target, entries]) => {
      const texts = [...new Set(entries.map(entry => entry.text))];
      try {
        const response = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: target, texts }),
        });
        if (!response.ok) throw new Error(`Translation returned ${response.status}`);
        const payload = await response.json();
        const translated = Array.isArray(payload?.translated) ? payload.translated : [];
        const byText = new Map(texts.map((text, index) => {
          const value = typeof translated[index] === 'string' && translated[index].trim()
            ? translated[index]
            : text;
          return [text, value] as const;
        }));
        for (const entry of entries) {
          const value = byText.get(entry.text) || entry.text;
          const key = `${entry.language}\u0000${entry.text}`;
          if (cacheRef.current.size > 5000) cacheRef.current.clear();
          cacheRef.current.set(key, value);
          entry.resolve(value);
        }
      } catch {
        // A provider outage must not blank the page or break React rendering.
        for (const entry of entries) entry.resolve(entry.text);
      }
    }));

    if (pendingRef.current.length) {
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void flushRef.current();
      }, 0);
    }
  }, []);
  flushRef.current = flush;

  const translate = useCallback((text: string): Promise<string> => {
    const clean = text.trim();
    if (!clean || language === 'en' || translationScope !== 'public') return Promise.resolve(text);
    const curated = curatedTranslation(clean, language);
    if (curated) return Promise.resolve(curated);
    const key = `${language}\u0000${clean}`;
    const cached = cacheRef.current.get(key);
    if (cached !== undefined) return Promise.resolve(cached);
    return new Promise(resolve => {
      pendingRef.current.push({ text: clean, language, resolve });
      if (timerRef.current === null) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          void flushRef.current();
        }, 0);
      }
    });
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

/** Localize a string without touching React's DOM or input values. */
export function useLocalizedText(text: string): string {
  const { language, translate, translationScope } = useLanguage();
  const canTranslate = translationScope === 'public';
  const curated = canTranslate ? curatedTranslation(text, language) : null;
  const [value, setValue] = useState(canTranslate ? curated || text : text);

  useEffect(() => {
    let active = true;
    setValue(canTranslate ? curated || text : text);
    if (canTranslate && !curated && language !== 'en') {
      void translate(text).then(result => { if (active) setValue(result); });
    }
    return () => { active = false; };
  }, [text, language, curated, translate, canTranslate]);

  return value;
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
