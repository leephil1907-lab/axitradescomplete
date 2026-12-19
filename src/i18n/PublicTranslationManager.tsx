import { useEffect } from 'react';
import { curatedTranslation, type LanguageCode } from './languages';
import { extraCuratedTranslation } from './pageTranslations';

type Translate = (text: string) => Promise<string>;
type TranslationState = { original: string; translated: string };
type AttributeState = Map<string, TranslationState>;

const SKIP_SELECTOR = [
  'script', 'style', 'textarea', 'select', 'svg', 'code', 'pre',
  '[data-translate="no"]', '[translate="no"]', '[data-axi-private]',
  '[data-axi-localized]', '[data-language-selector]',
].join(',');
const TRANSLATABLE_ATTRIBUTES = ['placeholder', 'aria-label', 'title', 'alt'] as const;

function publicScope(): boolean {
  return document.documentElement.dataset.axiTranslationScope === 'public';
}

function cleanText(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

function eligibleText(node: Text, states: Map<Text, TranslationState>): string | null {
  const raw = node.nodeValue || '';
  if (states.get(node)?.translated === raw) return null;
  if (!raw.trim() || node.parentElement?.closest(SKIP_SELECTOR)) return null;
  const clean = cleanText(raw);
  if (!/[A-Za-z]{2}/.test(clean) || clean.length > 8000 || /[<>]/.test(clean)) return null;
  if (/^(?:https?:\/\/|www\.)/i.test(clean)) return null;
  return clean;
}

function splitTranslationText(text: string, maxLength = 360): string[] {
  if (text.length <= maxLength) return [text];
  const sentences = text.match(/[^.!?。！？]+[.!?。！？]?/g) || [text];
  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    const words = sentence.trim().split(/\s+/).filter(Boolean);
    for (const word of words) {
      if (word.length > maxLength) {
        if (current) chunks.push(current);
        current = '';
        for (let offset = 0; offset < word.length; offset += maxLength) {
          chunks.push(word.slice(offset, offset + maxLength));
        }
        continue;
      }
      const next = current ? current + ' ' + word : word;
      if (next.length > maxLength && current) {
        chunks.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current && /[.!?。！？]$/.test(sentence.trim())) {
      chunks.push(current);
      current = '';
    }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [text.slice(0, maxLength)];
}

/**
 * Public pages use the configured server translation fallback. Authenticated
 * pages use curated local strings only: customer names, messages, balances,
 * and other private content are never sent to a translation provider.
 */
export default function PublicTranslationManager({ language, translate, scope }: {
  language: LanguageCode;
  translate: Translate;
  scope: 'private' | 'public';
}) {
  useEffect(() => {
    if (language === 'en' || typeof MutationObserver === 'undefined') return;
    let disposed = false;
    let version = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const states = new Map<Text, TranslationState>();
    const attributeStates = new WeakMap<Element, AttributeState>();
    const trackedElements = new Set<Element>();
    const translations = new Map<string, string>();
    const pending = new Map<string, Promise<string>>();

    const restore = () => {
      for (const [node, state] of states) {
        if (node.isConnected && node.nodeValue === state.translated) node.nodeValue = state.original;
      }
      states.clear();
      for (const element of trackedElements) {
        const attrs = attributeStates.get(element);
        if (!element.isConnected || !attrs) continue;
        for (const [name, state] of attrs) {
          if (element.getAttribute(name) === state.translated) element.setAttribute(name, state.original);
        }
      }
      trackedElements.clear();
    };

    const resolve = (text: string): Promise<string> => {
      if (scope === 'private') return Promise.resolve(curatedTranslation(text, language) || text);
      const cached = translations.get(text);
      if (cached !== undefined) return Promise.resolve(cached);
      const inFlight = pending.get(text);
      if (inFlight) return inFlight;
      const request = Promise.resolve()
        .then(async () => {
          const chunks = splitTranslationText(text);
          const translated = await Promise.all(chunks.map(async chunk => {
            const value = await translate(chunk).catch(() => chunk);
            return value === chunk ? extraCuratedTranslation(chunk, language) || chunk : value;
          }));
          return translated.join(' ');
        })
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
      if (disposed || (scope === 'public' && !publicScope())) {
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

      const textCandidates = nodes.flatMap(textNode => {
        const clean = eligibleText(textNode, states);
        if (!clean) return [];
        if (scope === 'public' && translations.get(clean) === clean) return [];
        return [{ textNode, clean }];
      });

      const attributeCandidates: Array<{ element: Element; name: string; original: string; clean: string }> = [];
      root.querySelectorAll('*').forEach(element => {
        if (element.closest(SKIP_SELECTOR)) return;
        let saved = attributeStates.get(element);
        if (!saved) {
          saved = new Map();
          attributeStates.set(element, saved);
        }
        for (const name of TRANSLATABLE_ATTRIBUTES) {
          const raw = element.getAttribute(name);
          if (raw === null || !raw.trim()) continue;
          const previous = saved.get(name);
          if (previous?.translated === raw) continue;
          const clean = cleanText(raw);
          if (!/[A-Za-z]{2}/.test(clean) || clean.length > 200 || /[<>]/.test(clean)) continue;
          if (scope === 'public' && translations.get(clean) === clean) continue;
          attributeCandidates.push({ element, name, original: raw, clean });
          trackedElements.add(element);
        }
      });

      const unique = [...new Set([
        ...textCandidates.map(item => item.clean),
        ...attributeCandidates.map(item => item.clean),
      ])];
      if (!unique.length) return;
      const results = new Map<string, string>();
      await Promise.all(unique.map(async text => results.set(text, await resolve(text))));
      if (disposed || currentVersion !== version || (scope === 'public' && !publicScope())) return;

      for (const { textNode, clean } of textCandidates) {
        const translated = results.get(clean);
        const raw = textNode.nodeValue || '';
        if (!translated || translated === clean || cleanText(raw) !== clean || !textNode.isConnected) continue;
        const leading = raw.match(/^\s*/)?.[0] || '';
        const trailing = raw.match(/\s*$/)?.[0] || '';
        const value = leading + translated + trailing;
        states.set(textNode, { original: raw, translated: value });
        textNode.nodeValue = value;
      }

      for (const { element, name, original, clean } of attributeCandidates) {
        const translated = results.get(clean);
        const current = element.getAttribute(name);
        if (!translated || translated === clean || current !== original || !element.isConnected) continue;
        const leading = original.match(/^\s*/)?.[0] || '';
        const trailing = original.match(/\s*$/)?.[0] || '';
        const value = leading + translated + trailing;
        let saved = attributeStates.get(element);
        if (!saved) {
          saved = new Map();
          attributeStates.set(element, saved);
        }
        saved.set(name, { original, translated: value });
        element.setAttribute(name, value);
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
      if (scope === 'public' && !publicScope()) {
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
      attributeFilter: ['placeholder', 'aria-label', 'title', 'alt', 'data-axi-translation-scope'],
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
