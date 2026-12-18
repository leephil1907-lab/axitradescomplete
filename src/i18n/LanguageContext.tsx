import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS, curatedTranslation, normalizeLanguage, type LanguageCode } from './languages';

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  translate: (text: string) => Promise<string>;
  isRTL: boolean;
}

const defaultContext: LanguageContextValue = {
  language: 'en',
  setLanguage: () => undefined,
  translate: async text => text,
  isRTL: false,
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
 * Language is React state, not a DOM rewrite. Components opt into localized
 * text with <T> or useLocalizedText; private account content is never sent by
 * this provider unless a component explicitly asks for a public UI string.
 */
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(initialLanguage);
  const cacheRef = useRef(new Map<string, string>());
  const pendingRef = useRef<PendingTranslation[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  const setLanguage = useCallback((next: LanguageCode) => {
    const normalized = normalizeLanguage(next);
    if (normalized) setLanguageState(normalized);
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
    if (!clean || language === 'en') return Promise.resolve(text);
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
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    translate,
    isRTL: language === 'ar',
  }), [language, setLanguage, translate]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

/** Localize a string without touching React's DOM or input values. */
export function useLocalizedText(text: string): string {
  const { language, translate } = useLanguage();
  const curated = curatedTranslation(text, language);
  const [value, setValue] = useState(curated || text);

  useEffect(() => {
    let active = true;
    setValue(curated || text);
    if (!curated && language !== 'en') {
      void translate(text).then(result => { if (active) setValue(result); });
    }
    return () => { active = false; };
  }, [text, language, curated, translate]);

  return value;
}

export function T({ children }: { children: string }) {
  return <span>{useLocalizedText(children)}</span>;
}

export function LanguageSelector({ className = '' }: { className?: string }) {
  const { language, setLanguage } = useLanguage();
  return (
    <select
      aria-label="Language"
      data-language-selector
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
