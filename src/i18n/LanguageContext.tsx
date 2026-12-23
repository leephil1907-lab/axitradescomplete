import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGE_OPTIONS, curatedPhraseTranslation, curatedTranslation, normalizeLanguage, type LanguageCode } from './languages';
import PublicTranslationManager from './PublicTranslationManager';
import { Check, ChevronDown } from 'lucide-react';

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
      return Promise.resolve(curatedPhraseTranslation(clean, language) || text);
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
  return translationScope === 'public' ? curatedPhraseTranslation(text, language) || text : text;
}

export function T({ children }: { children: string }) {
  return <span data-axi-localized="true">{useLocalizedText(children)}</span>;
}

/**
 * Site-wide language dropdown. One themed, listbox-style control replaces the
 * native <select> that rendered as an unstyled OS popup (e.g. the Android
 * bottom-sheet) in the header, login and preferences. `className` styles the
 * trigger; `wrapperClassName` carries layout/visibility classes; the menu
 * aligns to the trigger's right edge by default ('left' for full-width rows).
 */
export function LanguageSelector({ className = '', wrapperClassName = '', align = 'right' }: { className?: string; wrapperClassName?: string; align?: 'left' | 'right' }) {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = LANGUAGE_OPTIONS.find(option => option.code === language) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const closeMenu = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const optionElements = () => Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' && open) { event.preventDefault(); closeMenu(); return; }
    if (!open && event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      window.setTimeout(() => {
        const items = optionElements();
        const selectedIndex = items.findIndex(item => item.getAttribute('aria-selected') === 'true');
        (items[selectedIndex >= 0 ? selectedIndex : 0])?.focus();
      }, 0);
      return;
    }
    if (!open) return;
    const items = optionElements();
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const next = items[(index + direction + items.length) % items.length];
      (next ?? items[0])?.focus();
    } else if (event.key === 'Home') { event.preventDefault(); items[0]?.focus(); }
    else if (event.key === 'End') { event.preventDefault(); items[items.length - 1]?.focus(); }
  };

  return (
    <div
      ref={rootRef}
      data-language-selector
      data-translate="no"
      translate="no"
      className={`relative ${wrapperClassName}`}
      onKeyDown={handleKeyDown}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false); }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label="Language"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className={`flex w-full items-center justify-between gap-2 ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true">{selected.flag}</span>
          <span className="truncate" dir="auto">{selected.nativeLabel}</span>
        </span>
        <ChevronDown size={14} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Language"
          className={`absolute top-[calc(100%+8px)] z-50 max-h-[60vh] w-full min-w-[11rem] max-w-[16rem] overflow-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#151517] ${align === 'left' ? 'left-0' : 'right-0'}`}
        >
          {LANGUAGE_OPTIONS.map(option => (
            <li key={option.code}>
              <button
                type="button"
                role="option"
                aria-selected={option.code === language}
                onClick={() => { setLanguage(option.code); closeMenu(); }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#E3000F]/40 ${option.code === language ? 'bg-slate-100 font-semibold text-slate-900 dark:bg-white/10 dark:text-white' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5'}`}
              >
                <span aria-hidden="true">{option.flag}</span>
                <span className="flex-1" dir="auto">{option.nativeLabel}</span>
                {option.code === language && <Check size={15} aria-hidden="true" className="shrink-0 text-[#E3000F]" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
