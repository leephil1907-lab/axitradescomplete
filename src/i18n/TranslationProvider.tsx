import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LANGUAGES, translate, type LanguageCode } from './translations';

type TranslationContextValue = {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  t: (source: string) => string;
};

const TranslationContext = createContext<TranslationContextValue | null>(null);

function initialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem('axi_language');
    if (LANGUAGES.some(item => item.code === saved)) return saved as LanguageCode;
    const profile = JSON.parse(localStorage.getItem('axi_profile_prefs') || '{}');
    if (LANGUAGES.some(item => item.code === profile.language)) return profile.language as LanguageCode;
  } catch { /* use English when browser storage is unavailable */ }
  return 'en';
}

export function TranslationProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);

  useEffect(() => {
    try { localStorage.setItem('axi_language', language); } catch { /* private browsing */ }
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  const value = useMemo<TranslationContextValue>(() => ({
    language,
    setLanguage,
    t: (source: string) => translate(source, language),
  }), [language]);

  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>;
}

export function useTranslation() {
  const context = useContext(TranslationContext);
  if (!context) throw new Error('useTranslation must be used inside TranslationProvider.');
  return context;
}
