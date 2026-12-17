import type { Locale } from '@/lib/i18n';
import { redirect } from 'next/navigation';
import { auth } from './server';

// The signed-in user, or a redirect to the sign-in page. Call this at the top
// of every protected page: the proxy redirects too, but a page must not rely
// on that alone.
export async function requireUser(locale: Locale) {
  const { data: session } = await auth.getSession();
  if (!session?.user) redirect(`/${locale}/auth/sign-in`);
  return session.user;
}
