import { describe, expect, it, vi } from 'vitest';
import {
  alignTranslationBatch,
  decodeTranslationEntities,
  normalizeTranslationTarget,
  prepareTranslationBatch,
  translateGoogleBatch,
} from './translation';

describe('translation request and provider contracts', () => {
  it('normalizes supported targets and retains filtered input positions', () => {
    expect(normalizeTranslationTarget('zh')).toBe('zh-CN');
    expect(normalizeTranslationTarget('en')).toBeNull();
    const prepared = prepareTranslationBatch(['Markets', '', 'Private <value>', 'Accounts']);
    expect(prepared.input).toEqual(['Markets', '', 'Private <value>', 'Accounts']);
    expect(prepared.texts).toEqual(['Markets', 'Accounts']);
    expect(prepared.indices).toEqual([0, 3]);
    expect(alignTranslationBatch(prepared.input, prepared.indices, ['Marchés', 'Comptes']))
      .toEqual(['Marchés', '', 'Private <value>', 'Comptes']);
  });

  it('decodes Google text entities without changing ordinary punctuation', () => {
    expect(decodeTranslationEntities('L&apos;argent &amp; les march&#233;s &#x2014; OK'))
      .toBe('L\'argent & les marchés — OK');
  });

  it('requires a server-side key and sends a bounded batch to Google', async () => {
    await expect(translateGoogleBatch(['Markets'], 'fr', { apiKey: '' })).rejects.toThrow('not configured');
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { translations: [{ translatedText: 'March&#233;s &amp; comptes' }] } }),
    });
    const result = await translateGoogleBatch(['Markets'], 'fr', { apiKey: 'test-key', fetchImpl: fetchImpl as any });
    expect(result).toEqual(['Marchés & comptes']);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url).startsWith('https://translation.googleapis.com/language/translate/v2?')).toBe(true);
    expect(JSON.parse(init.body)).toEqual({ q: ['Markets'], source: 'en', target: 'fr', format: 'text' });
    expect(String(url)).not.toContain('test-key</');
  });

  it('rejects incomplete or empty provider batches instead of shifting values', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { translations: [{ translatedText: 'Marchés' }] } }),
    });
    await expect(translateGoogleBatch(['Markets', 'Accounts'], 'fr', { apiKey: 'key', fetchImpl: fetchImpl as any }))
      .rejects.toThrow('incomplete batch');
  });
});
