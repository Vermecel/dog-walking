import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { mutedText, smallButton } from '@/app/ui/styles';
import { requireUser } from '@/lib/auth/require-user';
import type { Locale } from '@/lib/i18n';
import { getDictionary, localeFromParams } from '../../dictionaries';
import { AddWalkerForm } from './add-walker-form';

// /[lang]/walkers/new: add someone who hasn't signed up yet
export default async function NewWalkerPage({ params }: PageProps<'/[lang]/walkers/new'>) {
  const locale = await localeFromParams(params);
  const dictionary = await getDictionary(locale);

  return (
    <div className="relative">
      <Link href={`/${locale}/schedule`} className={`${smallButton} absolute top-4 left-4 z-10`}>
        ‹ {dictionary.profile.backToSchedule}
      </Link>
      {/* The session is only known per request */}
      <Suspense fallback={<p className={`${mutedText} pt-20 text-center`}>…</p>}>
        <SignedIn locale={locale}>
          <AddWalkerForm locale={locale} text={dictionary.walkers} errors={dictionary.errors} />
        </SignedIn>
      </Suspense>
    </div>
  );
}

async function SignedIn({ locale, children }: { locale: Locale; children: ReactNode }) {
  await requireUser(locale);
  return children;
}
