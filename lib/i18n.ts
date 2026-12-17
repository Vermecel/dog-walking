// Supported languages. Shared by the proxy (server), pages and the language
// toggle (browser), so it must not import any server-only code.

export const locales = ['en', 'nl'] as const;
export type Locale = (typeof locales)[number];

// Used when the browser asks for neither English nor Dutch
export const defaultLocale: Locale = 'en';

// Remembers the visitor's choice from the language toggle
export const LOCALE_COOKIE = 'lang';

export function hasLocale(value: string | undefined): value is Locale {
  return (locales as readonly string[]).includes(value ?? '');
}

// The language sent by a form's hidden `lang` field (see AuthForm)
export function localeFromFormData(formData: FormData): Locale {
  const value = formData.get('lang');
  return typeof value === 'string' && hasLocale(value) ? value : defaultLocale;
}

// The same page in another language: swaps the first path segment,
// e.g. ('/en/auth/sign-in', 'nl') -> '/nl/auth/sign-in'
export function switchLocalePath(pathname: string, locale: Locale): string {
  const [, , ...rest] = pathname.split('/');
  return ['', locale, ...rest].join('/');
}
