'use client';

import { usePathname } from 'next/navigation';
import { Suspense } from 'react';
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
export function LanguageToggle(props: LanguageToggleProps) {
  const other: Locale = props.locale === 'en' ? 'nl' : 'en';
  // On pages whose URL is only known per request (like /users/[id]), the
  // current path isn't available while prerendering. Until it is, the button
  // links to the other language's home page.
  return (
    <Suspense fallback={<LanguageLink {...props} other={other} href={`/${other}`} />}>
      <CurrentPageLanguageLink {...props} other={other} />
    </Suspense>
  );
}

type LinkProps = LanguageToggleProps & { other: Locale };

function CurrentPageLanguageLink(props: LinkProps) {
  const pathname = usePathname();
  return <LanguageLink {...props} href={switchLocalePath(pathname, props.other)} />;
}

function LanguageLink({ text, other, href }: LinkProps & { href: string }) {
  // Remember the choice, so the proxy picks it for URLs without a language (e.g. "/")
  function rememberChoice() {
    document.cookie = `${LOCALE_COOKIE}=${other}; path=/; max-age=31536000; SameSite=Lax`;
  }

  return (
    <a
      href={href}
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
