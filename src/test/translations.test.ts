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
  
  it('covers the core Axi page journeys in every non-English language', () => {
    const pageLabels = [
      'Welcome',
      'Deposits and Withdrawals',
      'See Payment Options',
      'Create your',
      'Country of residence',
      'Open positions',
      'Order history',
      'Live prices',
      'Account overview',
    ];
    for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja'] as const) {
      for (const label of pageLabels) {
        expect(translate(label, language), language + ': ' + label).not.toBe(label);
      }
    }
  });

  it('keeps source copy recoverable when a user changes the selected language', () => {
    expect(translate('Deposits and Withdrawals', 'ar')).not.toBe('Deposits and Withdrawals' );
    expect(translate('Open Positions', 'es')).not.toBe('Open Positions');
    expect(translate('Deposits and Withdrawals', 'en')).toBe('Deposits and Withdrawals');
  });
  it('translates known labels embedded inside longer page copy', () => {
    for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja'] as const) {
      const translatedLabel = translate('Deposits and Withdrawals', language);
      const sentence = translate('Visit Deposits and Withdrawals to manage funds.', language);
      expect(sentence).toContain(translatedLabel);
      expect(sentence).not.toBe('Visit Deposits and Withdrawals to manage funds.');
    }
  });

  it('translates key dashboard, funding, trading and settings labels in all languages', () => {
    const labels = [
      'Trading workspace', 'Account mode', 'Practice balance', 'Account balance',
      'Floating P/L', 'Free Margin', 'Margin Level', 'Total deposits',
      'Deposits and Withdrawals', 'Every deposit is verified before it is credited',
      'Please enter a valid withdrawal amount',
      'Your withdrawal request could not be created. No funds were deducted.',
      'No live price is available for this instrument. No order was placed.',
      'The order was rejected. No position was opened.',
      'Account Security', 'Notification Preferences', 'Save Changes',
    ];
    for (const language of ['es', 'fr', 'de', 'pt', 'ar', 'zh', 'ja'] as const) {
      for (const label of labels) {
        expect(translate(label, language), language + ': ' + label).not.toBe(label);
      }
    }
  });

});