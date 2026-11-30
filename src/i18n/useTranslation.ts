import { useCallback } from 'react';
import { useGameStore } from '../store/useGameStore';
import {
  normalizeLanguage,
  SupportedLanguage,
  translate,
  TranslationKey,
} from './translations';

export function useTranslation(overrideLanguage?: SupportedLanguage) {
  const storeLang = useGameStore((s) => s.settings?.language);
  const language = normalizeLanguage(overrideLanguage ?? storeLang ?? 'tr');
  const intlLocale = language === 'en' ? 'en-US' : 'tr-TR';

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(language, key, params),
    [language]
  );

  return { language, intlLocale, t };
}
