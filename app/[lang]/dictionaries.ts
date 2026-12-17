import { hasLocale, type Locale } from '@/lib/i18n';
import { notFound } from 'next/navigation';
import type en from './dictionaries/en.json';

// All site text, per language. To change a translation, edit the JSON file.
// English is the reference: the type check fails if nl.json is missing a key.
export type Dictionary = typeof en;

const dictionaries: Record<Locale, () => Promise<Dictionary>> = {
  en: () => import('./dictionaries/en.json').then((module) => module.default),
  nl: () =>
    import('./dictionaries/nl.json').then((module) => module.default satisfies Dictionary),
};

export const getDictionary = (locale: Locale) => dictionaries[locale]();

// The language from a page's or layout's params; 404 for anything unsupported
export async function localeFromParams(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return lang;
}
