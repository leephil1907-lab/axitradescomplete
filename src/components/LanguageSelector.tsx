import { Languages } from 'lucide-react';
import { LANGUAGES } from '../i18n/translations';
import { useTranslation } from '../i18n/TranslationProvider';

export default function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useTranslation();
  return (
    <label className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.06] px-2 py-1.5 text-white/85">
      <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">Website language</span>
      <select
        aria-label="Website language"
        value={language}
        onChange={event => setLanguage(event.target.value as (typeof LANGUAGES)[number]['code'])}
        className={`min-w-0 bg-transparent text-xs font-semibold text-white outline-none ${compact ? 'max-w-[5.8rem]' : 'max-w-[7.4rem]'}`}
      >
        {LANGUAGES.map(item => (
          <option key={item.code} value={item.code} className="bg-[#0C0C0D] text-white">
            {item.flag} {item.native}
          </option>
        ))}
      </select>
    </label>
  );
}
