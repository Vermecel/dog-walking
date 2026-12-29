import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { mutedText, smallButton } from '@/app/ui/styles';
import { getMyRole } from '@/lib/auth/my-role';
import { requireUser } from '@/lib/auth/require-user';
import type { Locale } from '@/lib/i18n';
import { canManageWalkers } from '@/lib/roles';
import { getDictionary, localeFromParams } from '../../dictionaries';
import { AddWalkerForm } from './add-walker-form';

// /[lang]/walkers/new: add someone who hasn't signed up yet (needs a role)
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
        <CanManageWalkers locale={locale}>
          <AddWalkerForm locale={locale} text={dictionary.walkers} errors={dictionary.errors} />
        </CanManageWalkers>
      </Suspense>
    </div>
  );
}

// Shows the form only to someone allowed to add walkers; others go back to
// the schedule (the action checks this too)
async function CanManageWalkers({ locale, children }: { locale: Locale; children: ReactNode }) {
  const me = await requireUser(locale);
  if (!canManageWalkers(await getMyRole(me.id))) redirect(`/${locale}/schedule`);
  return children;
}
