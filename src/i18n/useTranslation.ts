import { useCallback } from 'react';
import { useGameStore } from '../store/useGameStore';
import {
  getIntlLocale,
  normalizeLanguage,
  SupportedLanguage,
  translate,
  TranslationKey,
} from './translations';

export function useTranslation(overrideLanguage?: SupportedLanguage) {
  const storeLanguage = useGameStore((s) => s.settings.language);
  const updateSettings = useGameStore((s) => s.updateSettings);

  const language: SupportedLanguage = normalizeLanguage(
    overrideLanguage ?? storeLanguage
  );

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) =>
      translate(language, key, params),
    [language]
  );

  const setLanguage = useCallback(
    (nextLang: SupportedLanguage) => {
      updateSettings({ language: normalizeLanguage(nextLang) });
    },
    [updateSettings]
  );

  return {
    language,
    setLanguage,
    t,
    intlLocale: getIntlLocale(language),
  };
}
