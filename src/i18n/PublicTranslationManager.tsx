import { useEffect } from 'react';
import type { LanguageCode } from './languages';

type Translate = (text: string) => Promise<string>;
type TranslationState = { original: string; translated: string };

const SKIP_SELECTOR = [
  'script', 'style', 'input', 'textarea', 'select', 'svg', 'code', 'pre',
  'form', '[data-translate="no"]', '[translate="no"]', '[data-axi-private]',
  '[data-axi-localized]', '[data-language-selector]',
].join(',');

function publicScope(): boolean {
  return document.documentElement.dataset.axiTranslationScope === 'public';
}

function cleanText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function eligibleText(node: Text, states: Map<Text, TranslationState>): string | null {
  const raw = node.nodeValue || '';
  // Our own characterData mutation must not start another translation pass.
  if (states.get(node)?.translated === raw) return null;
  if (!raw.trim() || node.parentElement?.closest(SKIP_SELECTOR)) return null;
  const clean = cleanText(raw);
  // The source application is English. Avoid numbers, tickers, URLs, markup,
  // and very long copy; the server applies the same bounds as a second guard.
  if (!/[A-Za-z]{2}/.test(clean) || clean.length > 400 || /[<>]/.test(clean)) return null;
  if (/^(?:https?:\/\/|www\.)/i.test(clean)) return null;
  return clean;
}

/**
 * Translate signed-out public text nodes without asking React to rewrite its
 * virtual DOM. The cache lets React re-render the original English source and
 * then reapply the same translation without another provider request. Private,
 * loading, form, localized, and language-control scopes are never sent.
 */
export default function PublicTranslationManager({ language, translate, scope }: { language: LanguageCode; translate: Translate; scope: 'private' | 'public' }) {
  useEffect(() => {
    if (language === 'en' || typeof MutationObserver === 'undefined') return;
    let disposed = false;
    let version = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const states = new Map<Text, TranslationState>();
    const translations = new Map<string, string>();
    const pending = new Map<string, Promise<string>>();

    const restore = () => {
      for (const [node, state] of states) {
        if (node.isConnected && node.nodeValue === state.translated) node.nodeValue = state.original;
      }
      states.clear();
    };

    const translateCached = (text: string): Promise<string> => {
      const cached = translations.get(text);
      if (cached !== undefined) return Promise.resolve(cached);
      const inFlight = pending.get(text);
      if (inFlight) return inFlight;
      const request = Promise.resolve()
        .then(() => translate(text))
        .catch(() => text)
        .then(value => {
          translations.set(text, value);
          pending.delete(text);
          return value;
        });
      pending.set(text, request);
      return request;
    };

    const apply = async (currentVersion: number) => {
      if (disposed || scope !== 'public' || !publicScope()) {
        restore();
        return;
      }
      const root = document.getElementById('root') || document.body;
      if (!root) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: Text[] = [];
      let node = walker.nextNode();
      while (node) {
        if (node instanceof Text) nodes.push(node);
        node = walker.nextNode();
      }
      // Walk the complete public tree. Limiting this list to the first 120 text
      // nodes silently leaves later sections (including market tables) in English.
      const candidates = nodes.flatMap(textNode => {
        const clean = eligibleText(textNode, states);
        if (!clean) return [];
        // A cached English fallback needs no DOM write and must not be sent
        // repeatedly. A different cached translation can be reapplied after
        // React restores the original source text.
        if (translations.get(clean) === clean) return [];
        return [{ textNode, clean }];
      });
      const unique = [...new Set(candidates.map(entry => entry.clean))];
      if (!unique.length) return;

      const results = new Map<string, string>();
      await Promise.all(unique.map(async text => {
        results.set(text, await translateCached(text));
      }));
      if (disposed || currentVersion !== version || scope !== 'public' || !publicScope()) return;

      for (const { textNode, clean } of candidates) {
        const translated = results.get(clean);
        const raw = textNode.nodeValue || '';
        // Do not overwrite a React update that happened while the request was
        // in flight. The next observer pass will handle the new source text.
        if (!translated || translated === clean || cleanText(raw) !== clean || !textNode.isConnected) continue;
        const leading = raw.match(/^\s*/)?.[0] || '';
        const trailing = raw.match(/\s*$/)?.[0] || '';
        const value = `${leading}${translated}${trailing}`;
        states.set(textNode, { original: raw, translated: value });
        textNode.nodeValue = value;
      }
    };

    const schedule = () => {
      if (disposed) return;
      const currentVersion = ++version;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void apply(currentVersion);
      }, 60);
    };

    const observer = new MutationObserver(() => {
      if (scope !== 'public' || !publicScope()) {
        restore();
        return;
      }
      schedule();
    });
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-axi-translation-scope'],
    });
    schedule();

    return () => {
      disposed = true;
      observer.disconnect();
      if (timer !== null) clearTimeout(timer);
      restore();
    };
  }, [language, translate, scope]);

  return null;
}
