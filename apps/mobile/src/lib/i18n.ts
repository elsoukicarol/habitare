import { I18n } from 'i18n-js';

import en from '@/locales/en.json';

export const i18n = new I18n(
  { en },
  {
    locale: 'en',
    defaultLocale: 'en',
    enableFallback: true,
    missingBehavior: 'guess',
  },
);

/**
 * The backend's user.language column still carries 'es' for legacy rows;
 * the client renders English only.
 */
export type Language = 'es' | 'en';

export function t(key: string, options?: Record<string, string | number>): string {
  return i18n.t(key, options);
}
