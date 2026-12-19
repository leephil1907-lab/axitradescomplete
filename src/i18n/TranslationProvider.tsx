import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LANGUAGES, translate, type LanguageCode } from './translations';

type TranslationContextValue = {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  t: (source: string) => string;
};

type OriginalText = { source: string; translated: string };
type OriginalAttributes = Map<string, OriginalText>;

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
  const originals = useRef(new WeakMap<Node, OriginalText>());
  const attributeOriginals = useRef(new WeakMap<Element, OriginalAttributes>());

  useEffect(() => {
    try { localStorage.setItem('axi_language', language); } catch { /* private browsing */ }
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';

    const textSources = originals.current;
    const attributeSources = attributeOriginals.current;
    const ignored = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'SVG']);

    const translateText = (node: Text) => {
      const parent = node.parentElement;
      if (!parent || ignored.has(parent.tagName) || parent.closest('[data-no-translate]')) return;
      const current = node.nodeValue || '';
      const previous = textSources.get(node);
      // React can reuse a text node for a different label. Treat that new
      // English value as the source instead of repeatedly restoring stale copy.
      const source = previous && current === previous.translated ? previous.source : current;
      const trimmed = source.trim();
      if (!trimmed) return;
      const translated = translate(trimmed, language);
      const leading = source.match(/^\\s*/)?.[0] || '';
      const trailing = source.match(/\\s*$/)?.[0] || '';
      const next = translated === trimmed ? source : leading + translated + trailing;
      textSources.set(node, { source, translated: next });
      if (current !== next) node.nodeValue = next;
    };

    const translateAttributes = (element: Element) => {
      if (element.closest('[data-no-translate]')) return;
      const attrs = ['placeholder', 'aria-label', 'title', 'alt'];
      let saved = attributeSources.get(element);
      if (!saved) { saved = new Map(); attributeSources.set(element, saved); }
      for (const attr of attrs) {
        const current = element.getAttribute(attr);
        if (current === null) continue;
        const previous = saved.get(attr);
        const source = previous && current === previous.translated ? previous.source : current;
        const next = translate(source, language);
        saved.set(attr, { source, translated: next });
        if (current !== next) element.setAttribute(attr, next);
      }
    };

    const scan = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) { translateText(root as Text); return; }
      if (root.nodeType !== Node.ELEMENT_NODE && root !== document.body) return;
      const element = root as Element;
      if (ignored.has(element.tagName) || element.closest?.('[data-no-translate]')) return;
      translateAttributes(element);
      element.childNodes.forEach(scan);
    };

    if (document.body) scan(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') translateText(record.target as Text);
        if (record.type === 'attributes' && record.target instanceof Element) translateAttributes(record.target);
        record.addedNodes.forEach(scan);
      }
    });
    if (document.body) observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title', 'alt'] });
    return () => observer.disconnect();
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
