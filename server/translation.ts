export const TRANSLATION_TARGETS = ['de', 'es', 'fr', 'it', 'ja', 'pt', 'ar', 'zh-CN'] as const;
export type TranslationTarget = typeof TRANSLATION_TARGETS[number];

export class TranslationProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TranslationProviderError';
  }
}

/** Normalize the small set of target codes accepted by the public UI. */
export function normalizeTranslationTarget(value: unknown): TranslationTarget | null {
  const raw = String(value ?? '').trim();
  const candidate = raw === 'zh' ? 'zh-CN' : raw;
  return TRANSLATION_TARGETS.find(target => target === candidate) || null;
}

export function cleanTranslationText(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export interface PreparedTranslationBatch {
  /** Original positions are retained so filtered items cannot shift a response. */
  input: string[];
  texts: string[];
  indices: number[];
}

/**
 * Prepare a bounded browser batch. Invalid/private-looking markup is never sent
 * upstream; it remains at its original position in the eventual response.
 */
export function prepareTranslationBatch(raw: unknown): PreparedTranslationBatch {
  const input = (Array.isArray(raw) ? raw : []).slice(0, 30).map(cleanTranslationText);
  const indices = input
    .map((text, index) => ({ text, index }))
    .filter(({ text }) => text.length > 0 && text.length <= 400 && !/[<>]/.test(text))
    .map(({ index }) => index);
  return { input, texts: indices.map(index => input[index]), indices };
}

export function alignTranslationBatch(
  input: string[],
  indices: number[],
  translated: string[],
): string[] {
  const byPosition = new Map(indices.map((position, index) => [position, translated[index]]));
  return input.map((text, index) => byPosition.get(index) || text);
}

function decodeNumericEntity(entity: string): string {
  const hexadecimal = entity[1]?.toLowerCase() === 'x';
  const digits = entity.slice(hexadecimal ? 2 : 1);
  const codePoint = Number.parseInt(digits, hexadecimal ? 16 : 10);
  if (!Number.isFinite(codePoint) || codePoint < 0 || codePoint > 0x10ffff) return `&${entity};`;
  try {
    return String.fromCodePoint(codePoint);
  } catch {
    return `&${entity};`;
  }
}

/** Google returns text translations with HTML entities escaped. */
export function decodeTranslationEntities(value: string): string {
  const named: Record<string, string> = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity: string) => {
    if (entity[0] === '#') return decodeNumericEntity(entity);
    return named[entity.toLowerCase()] ?? match;
  });
}

interface GoogleTranslationOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Translate a batch through Google Cloud Translation v2. The key remains on the
 * server and is never included in browser requests or error messages.
 */
export async function translateGoogleBatch(
  texts: string[],
  target: TranslationTarget,
  options: GoogleTranslationOptions = {},
): Promise<string[]> {
  if (!texts.length) return [];
  const apiKey = options.apiKey ?? process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!apiKey) throw new TranslationProviderError('Translation is not configured.');
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = new URL('https://translation.googleapis.com/language/translate/v2');
  url.searchParams.set('key', apiKey);

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ q: texts, source: 'en', target, format: 'text' }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    throw new TranslationProviderError(`Translation provider request failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
  if (!response.ok) throw new TranslationProviderError(`Translation provider returned HTTP ${response.status}.`);

  const payload = await response.json().catch(() => null) as any;
  const translations = payload?.data?.translations;
  if (!Array.isArray(translations) || translations.length !== texts.length) {
    throw new TranslationProviderError('Translation provider returned an incomplete batch.');
  }
  return translations.map((entry: any, index: number) => {
    const value = entry?.translatedText;
    if (typeof value !== 'string' || !value.trim()) {
      throw new TranslationProviderError(`Translation provider returned an empty item at position ${index}.`);
    }
    return decodeTranslationEntities(value.trim());
  });
}
