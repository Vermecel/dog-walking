import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { mutedText, page, smallButton } from '@/app/ui/styles';
import { ViewAsBar } from '@/app/ui/view-as/view-as-bar';
import { getMyRoles } from '@/lib/auth/my-role';
import { requireUser } from '@/lib/auth/require-user';
import { addDays, parseDate } from '@/lib/calendar';
import type { Locale } from '@/lib/i18n';
import { canDeleteChangeLog, canSeeChangeLog } from '@/lib/roles';
import { getWalkLog, isLogId, type WalkLogEntry } from '@/lib/walk-log';
import { getDictionary, localeFromParams } from '../dictionaries';
import { EntryList } from './entry-list';

type SearchParams = Record<string, string | string[] | undefined>;

// /[lang]/change-log: who was put on or taken off which walk, when, and by
// whom. For anyone with a role; developers can delete entries (lib/roles.ts).
export default async function ChangeLogPage({ params, searchParams }: PageProps<'/[lang]/change-log'>) {
  const locale = await localeFromParams(params);

  return (
    <div className={page}>
      {/* The session and the URL are only known per request */}
      <Suspense fallback={<p className={`${mutedText} text-center`}>…</p>}>
        <ChangeLog locale={locale} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ChangeLog({ locale, searchParams }: { locale: Locale; searchParams: Promise<SearchParams> }) {
  const me = await requireUser(locale);
  const [dictionary, myRoles, query] = await Promise.all([getDictionary(locale), getMyRoles(me.id), searchParams]);
  if (!canSeeChangeLog(myRoles.current)) redirect(`/${locale}/schedule`);

  // ?before=<entry id>: older entries
  const before = isLogId(query.before) ? query.before : null;
  const { entries, hasOlder } = await getWalkLog(before);

  const text = dictionary.changeLog;
  const intlLocale = locale === 'nl' ? 'nl-NL' : 'en-GB';
  const walkDate = new Intl.DateTimeFormat(intlLocale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekdayName = new Intl.DateTimeFormat(intlLocale, { weekday: 'long', timeZone: 'UTC' });
  const changedAt = new Intl.DateTimeFormat(intlLocale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Amsterdam' });

  // "Friday 25 December 2026 · 20:00" or "every Tuesday · 09:00"
  const monday = parseDate('2026-01-05')!;
  const walkLabel = ({ date, weekday, time }: WalkLogEntry) => {
    const day = date
      ? walkDate.format(parseDate(date)!)
      : text.everyWeekday.replace('{weekday}', weekdayName.format(addDays(monday, weekday! - 1)));
    return `${day} · ${time}`;
  };

  // Names go in through a function, so that a "$" in one has no special meaning
  const rows = entries.map((entry) => ({
    id: entry.id,
    assigned: entry.assigned,
    label: (entry.assigned ? text.assigned : text.unassigned)
      .replace('{walk}', walkLabel(entry))
      .replace('{name}', () => entry.person ?? text.someone),
    details: [
      changedAt.format(entry.changedAt),
      entry.actor ? text.by.replace('{name}', () => entry.actor!) : text.byUnknown,
      ...(entry.reason ? [text.reasons[entry.reason]] : []),
    ].join(' · '),
  }));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <ViewAsBar roles={myRoles} text={dictionary.viewAs} roleNames={dictionary.roles} />
      <div>
        <Link href={`/${locale}/schedule`} className={smallButton}>
          ‹ {dictionary.profile.backToSchedule}
        </Link>
      </div>
      <header>
        <h1 className="text-2xl/9 font-bold">{text.title}</h1>
        <p className={`${mutedText} text-sm`}>{text.intro}</p>
      </header>

      {rows.length > 0 ? (
        <EntryList entries={rows} canDelete={canDeleteChangeLog(myRoles.current)} text={text} errors={dictionary.errors} />
      ) : (
        <p className={`${mutedText} text-sm`}>{text.empty}</p>
      )}

      {(before || hasOlder) && (
        <nav className="flex justify-between gap-2">
          {before ? (
            <Link href={`/${locale}/change-log`} className={smallButton}>
              ‹ {text.newest}
            </Link>
          ) : (
            <span />
          )}
          {hasOlder && (
            <Link href={`/${locale}/change-log?before=${entries[entries.length - 1].id}`} className={smallButton}>
              {text.older} ›
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
