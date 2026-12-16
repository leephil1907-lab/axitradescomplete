import { describe, expect, it } from 'vitest';
import { LANGUAGES, translate } from '../i18n/translations';

describe('Axi site translations', () => {
  it('offers the eight supported site languages', () => {
    expect(LANGUAGES.map(language => language.code)).toEqual(['en', 'es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja']);
  });

  it('translates Axi navigation labels from the English source', () => {
    expect(translate('Markets', 'es')).toBe('Mercados');
    expect(translate('Markets', 'fr')).toBe('Marchés');
    expect(translate('Markets', 'de')).toBe('Märkte');
    expect(translate('Markets', 'pt')).toBe('Mercados');
    expect(translate('Markets', 'ar')).toBe('الأسواق');
    expect(translate('Markets', 'zh')).toBe('市场');
    expect(translate('Markets', 'ja')).toBe('マーケット');
  });

  it('keeps English unchanged and safely falls back for untranslated phrases', () => {
    expect(translate('Open account', 'en')).toBe('Open account');
    expect(translate('An untranslated Axi phrase', 'es')).toBe('An untranslated Axi phrase');
  });

  it('translates the footer account action with its source capitalization', () => {
    expect(translate('Open Account', 'es')).toBe('Abrir cuenta');
    expect(translate('Open Account', 'fr')).toBe('Ouvrir un compte');
  });
});
