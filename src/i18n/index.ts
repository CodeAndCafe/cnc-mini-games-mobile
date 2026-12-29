import type { LanguageCode } from '../types/models';
import { lookupTranslation } from './messages';

export const SUPPORTED_LOCALES: readonly LanguageCode[] = ['vi'] as const;

export const LOCALE_LABELS: Record<LanguageCode, string> = {
  vi: 'VI',
};

export function translate(
  locale: LanguageCode,
  key: string,
  params?: Record<string, string | number>,
): string {
  const template = lookupTranslation(locale, key) ?? key;
  if (!params) {
    return template;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_, token: string) => {
    const value = params[token];
    return value !== undefined ? String(value) : `{{${token}}}`;
  });
}

export function getNextLocale(_current?: LanguageCode): LanguageCode {
  return 'vi';
}
