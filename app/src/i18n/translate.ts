import { de, type Dictionary, type TextKey } from './de';
import { en } from './en';

export type Language = 'de' | 'en';
export const LANGUAGES: Language[] = ['de', 'en'];
export const DEFAULT_LANGUAGE: Language = 'de';

/** Locale for number and date formatting (Intl). */
export const LOCALES: Record<Language, string> = { de: 'de-DE', en: 'en-GB' };

const dictionaries: Record<Language, Dictionary> = { de, en };

/** Looks up a text and fills {placeholders}. */
export function translate(
  language: Language,
  key: TextKey,
  params?: Record<string, string | number>,
): string {
  const template = dictionaries[language][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
