'use client';

import { usePathname } from 'next/navigation';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { LOCALE_COOKIE, switchLocalePath, type Locale } from '@/lib/i18n';
import { iconButton } from './styles';

type LanguageToggleProps = {
  locale: Locale;
  text: Pick<Dictionary['toggles'], 'otherLanguage' | 'otherLanguageShort'>;
};

// Links to the current page in the other language. A plain <a> (full page load),
// not next/link: switching language replaces the whole <html>, and only a fresh
// load re-runs the theme script that sets <html data-theme>.
export function LanguageToggle({ locale, text }: LanguageToggleProps) {
  const pathname = usePathname();
  const other: Locale = locale === 'en' ? 'nl' : 'en';

  // Remember the choice, so the proxy picks it for URLs without a language (e.g. "/")
  function rememberChoice() {
    document.cookie = `${LOCALE_COOKIE}=${other}; path=/; max-age=31536000; SameSite=Lax`;
  }

  return (
    <a
      href={switchLocalePath(pathname, other)}
      onClick={rememberChoice}
      hrefLang={other}
      lang={other}
      aria-label={text.otherLanguage}
      title={text.otherLanguage}
      className={iconButton}
    >
      {text.otherLanguageShort}
    </a>
  );
}
