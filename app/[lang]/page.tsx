import { auth } from '@/lib/auth/server';
import type { Locale } from '@/lib/i18n';
import { Suspense } from 'react';
import { signOut } from './auth/sign-out/actions';
import { getDictionary, localeFromParams, type Dictionary } from './dictionaries';
import { buttonPrimary, buttonSecondary, heading, mutedText, screen } from '@/app/ui/styles';

type SessionStatusProps = { locale: Locale; text: Dictionary['home'] };

// Reading the session reads cookies, so it renders at request time inside Suspense
async function SessionStatus({ locale, text }: SessionStatusProps) {
  const { data: session } = await auth.getSession();

  if (session?.user) {
    return (
      <>
        <h1 className={heading}>
          {text.loggedInAs} <span className="underline">{session.user.name}</span>
        </h1>
        <form action={signOut}>
          <input type="hidden" name="lang" value={locale} />
          <button type="submit" className={buttonPrimary}>
            {text.signOut}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <h1 className={heading}>{text.notLoggedIn}</h1>
      <a className={buttonPrimary} href={`/${locale}/auth/sign-in`}>
        {text.signIn}
      </a>
      <a className={buttonSecondary} href={`/${locale}/auth/sign-up`}>
        {text.signUp}
      </a>
    </>
  );
}

export default async function Home({ params }: PageProps<'/[lang]'>) {
  const locale = await localeFromParams(params);
  const { home } = await getDictionary(locale);

  return (
    <div className={screen}>
      <Suspense fallback={<p className={mutedText}>{home.loading}</p>}>
        <SessionStatus locale={locale} text={home} />
      </Suspense>
    </div>
  );
}
