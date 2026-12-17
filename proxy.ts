import { auth } from '@/lib/auth/server';
import { defaultLocale, hasLocale, LOCALE_COOKIE, locales, type Locale } from '@/lib/i18n';
import { NextResponse, type NextRequest } from 'next/server';

// Pages anyone may open; every other page needs a signed-in user. Written
// without the language prefix, so '/auth' covers /en/auth/... and /nl/auth/...
// ('/' is only the home page itself, not everything below it)
const publicPaths = ['/', '/auth'];

function isPublic(pathWithoutLocale: string) {
  return publicPaths.some((path) =>
    path === '/'
      ? pathWithoutLocale === '/'
      : pathWithoutLocale === path || pathWithoutLocale.startsWith(`${path}/`),
  );
}

// One auth check per language, so visitors are sent to the sign-in page in their language
const authGuards = Object.fromEntries(
  locales.map((locale) => [locale, auth.middleware({ loginUrl: `/${locale}/auth/sign-in` })]),
) as Record<Locale, ReturnType<typeof auth.middleware>>;

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, firstSegment, ...rest] = pathname.split('/');

  // No language in the URL: redirect to the same page with one, e.g. / -> /nl
  if (!hasLocale(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${preferredLocale(request)}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }

  // e.g. /nl/schedule -> /schedule, /nl and /nl/ -> /
  const pathWithoutLocale = `/${rest.join('/')}`.replace(/(.)\/$/, '$1');
  if (isPublic(pathWithoutLocale)) {
    return NextResponse.next();
  }

  // Signed out: redirected to the sign-in page. Each protected page also checks
  // the session itself (see requireUser), so this is a first line of defence.
  return authGuards[firstSegment](request);
}

// The language picked with the toggle, otherwise the browser's preferred language
function preferredLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (hasLocale(saved)) return saved;
  return fromAcceptLanguage(request.headers.get('accept-language')) ?? defaultLocale;
}

// Reads a header like "nl-NL,nl;q=0.9,en;q=0.8" and returns the first
// supported language in order of preference
function fromAcceptLanguage(header: string | null): Locale | undefined {
  if (!header) return undefined;

  const ranked = header
    .split(',')
    .map((entry) => {
      const [tag, ...params] = entry.trim().split(';');
      const quality = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return {
        language: tag.toLowerCase().split('-')[0], // "nl-NL" -> "nl"
        weight: quality ? Number(quality.slice(2)) : 1,
      };
    })
    .filter(({ weight }) => weight > 0)
    .sort((a, b) => b.weight - a.weight);

  return ranked.map(({ language }) => language).find(hasLocale);
}

export const config = {
  matcher: [
    // Every page, but not the auth API, Next's own files or files with an
    // extension (favicon.ico, images, ...)
    '/((?!api|_next|.*\\..*).*)',
  ],
};
