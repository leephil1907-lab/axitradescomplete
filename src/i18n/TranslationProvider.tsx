import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
  const [language, setLanguage] = useState<LanguageCode>(initialLanguage);\n  const originals = useRef(new WeakMap<Node, string>());\n  const attributeOriginals = useRef(new WeakMap<Element, Map<string, string>>());

  useEffect(() => {
    try { localStorage.setItem('axi_language', language); } catch { /* private browsing */ }
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';

    // Translate visible page copy without changing page data, amounts, symbols,
    // server responses or form values. Original text is retained per DOM node so
    // switching languages never translates a translation.
    const originals = new WeakMap<Node, string>();
    const attributeOriginals = new WeakMap<Element, Map<string, string>>();
    const ignored = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);

    const translateText = (node: Text) => {
      const parent = node.parentElement;
      if (!parent || ignored.has(parent.tagName) || parent.closest('[data-no-translate]')) return;
      if (!textSources.has(node)) textSources.set(node, node.nodeValue || '');
      const source = textSources.get(node) || '';
      const trimmed = source.trim();
      if (!trimmed) return;
      const translated = translate(trimmed, language);
      if (translated === trimmed) {
        if (node.nodeValue !== source) node.nodeValue = source;
        return;
      }
      const leading = source.match(/^\s*/)?.[0] || '';
      const trailing = source.match(/\s*$/)?.[0] || '';
      const next = leading + translated + trailing;
      if (node.nodeValue !== next) node.nodeValue = next;
    };

    const translateAttributes = (element: Element) => {
      if (element.closest('[data-no-translate]')) return;
      const attrs = ['placeholder', 'aria-label', 'title'];
      let saved = attributeSources.get(element);
      if (!saved) { saved = new Map(); attributeSources.set(element, saved); }
      for (const attr of attrs) {
        const current = element.getAttribute(attr);
        if (current === null) continue;
        if (!saved.has(attr)) saved.set(attr, current);
        const source = saved.get(attr)!;
        const next = translate(source, language);
        if (current !== next) element.setAttribute(attr, next);
      }
    };

    const scan = (root: Node) => {
      if (root.nodeType === Node.TEXT_NODE) { translateText(root as Text); return; }
      if (root.nodeType !== Node.ELEMENT_NODE && root !== document.body) return;
      const element = root as Element;
      if (element instanceof HTMLElement || element instanceof SVGElement) translateAttributes(element);
      element.childNodes.forEach(scan);
    };

    if (document.body) scan(document.body);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') translateText(record.target as Text);
        record.addedNodes.forEach(scan);
      }
    });
    if (document.body) observer.observe(document.body, { subtree: true, childList: true, characterData: true });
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
