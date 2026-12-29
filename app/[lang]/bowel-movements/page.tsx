import Link from 'next/link';
import { Suspense } from 'react';
import { PeriodNav } from '@/app/ui/period-nav';
import { card, mutedText, page, smallButton } from '@/app/ui/styles';
import { ViewAsBar } from '@/app/ui/view-as/view-as-bar';
import { getMyRoles } from '@/lib/auth/my-role';
import { requireUser } from '@/lib/auth/require-user';
import { hasStool } from '@/lib/bowel-kinds';
import { getBowelMovements, getDogs } from '@/lib/bowel-movements';
import { isSameMonth, localNow, monthWeeks, toISODate, weekDays } from '@/lib/calendar';
import type { Locale } from '@/lib/i18n';
import { periodTitle, readPeriod } from '@/lib/period';
import { canRecordBowelMovements } from '@/lib/roles';
import { getAssignments, slotKey } from '@/lib/walk-assignments';
import { getWalkTimes } from '@/lib/walk-times';
import { getDictionary, localeFromParams } from '../dictionaries';
import { dogDays, recordedCounts, type DayInfo } from './dog-days';
import { EntryDialog } from './entry-dialog';
import { graphTop, MonthGraph } from './month-graph';
import { WeekTable } from './week-table';

type SearchParams = Record<string, string | string[] | undefined>;

// /[lang]/bowel-movements: what each dog did on each walk of a week or month,
// with missing stool and urine highlighted: tables for a week, graphs for a
// month. For everyone who is signed in; those who may (lib/roles.ts) can click
// a walk or day to enter or change what the dogs did.
export default async function BowelMovementsPage({ params, searchParams }: PageProps<'/[lang]/bowel-movements'>) {
  const locale = await localeFromParams(params);

  return (
    <div className={page}>
      {/* The session and the URL are only known per request */}
      <Suspense fallback={<p className={`${mutedText} text-center`}>…</p>}>
        <Overview locale={locale} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Overview({ locale, searchParams }: { locale: Locale; searchParams: Promise<SearchParams> }) {
  const me = await requireUser(locale);

  const period = readPeriod(await searchParams);
  const { view, date } = period;
  const days = view === 'week' ? weekDays(date) : monthWeeks(date).flat().filter((day) => isSameMonth(day, date));

  const [dictionary, myRoles, dogs, walkTimes, movements, assignments] = await Promise.all([
    getDictionary(locale),
    getMyRoles(me.id),
    getDogs(),
    getWalkTimes(),
    getBowelMovements(toISODate(days[0]), toISODate(days[days.length - 1])),
    getAssignments(days[0], days[days.length - 1]),
  ]);
  const text = dictionary.bowelMovements;
  const intlLocale = locale === 'nl' ? 'nl-NL' : 'en-GB';
  const dayLabel = new Intl.DateTimeFormat(intlLocale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

  // The server checks who may enter something too (schedule/actions.ts)
  const now = localNow();
  const role = myRoles.current;
  const dayInfos = days.map((day): DayInfo => {
    const iso = toISODate(day);
    return {
      iso,
      label: dayLabel.format(day),
      dayOfMonth: day.getUTCDate(),
      isToday: now.startsWith(iso),
      walks: walkTimes.map(({ id, time }) => {
        const walk = assignments.get(slotKey(day, id));
        const walksIt = walk?.userId === me.id || walk?.second?.userId === me.id;
        return {
          id,
          time,
          upcoming: `${iso} ${time}` > now,
          canRecord: iso <= now.slice(0, 10) && canRecordBowelMovements(role, walksIt),
        };
      }),
    };
  });

  const perDog = dogs.map((dog) => {
    const theirDays = dogDays(dog.id, dogs, dayInfos, movements);
    return { dog, days: theirDays, recorded: recordedCounts(theirDays.flatMap((day) => day.walks)) };
  });
  const top = graphTop(perDog.flatMap((each) => each.days));

  const { bowelTitle, bowelKinds, clear, clearDog, bowelTooEarly, bowelFailed, close } = dictionary.schedule;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <ViewAsBar roles={myRoles} text={dictionary.viewAs} roleNames={dictionary.roles} />
      <div>
        <Link href={`/${locale}/schedule`} className={smallButton}>
          ‹ {dictionary.profile.backToSchedule}
        </Link>
      </div>
      <header>
        <p className={`${mutedText} text-sm font-medium`}>{text.title}</p>
        <h1 className="text-2xl/9 font-bold first-letter:uppercase">
          {periodTitle(period, intlLocale, dictionary.schedule.weekNumber)}
        </h1>
        <p className={`${mutedText} text-sm`}>
          {text.intro} {canRecordBowelMovements(role, false) ? text.howToEnter : text.howToEnterOwn}
        </p>
      </header>

      <PeriodNav path={`/${locale}/bowel-movements`} period={period} text={dictionary.schedule} />

      <EntryDialog
        dogs={dogs}
        movements={movements}
        text={{ bowelTitle, bowelKinds, clear, clearDog, bowelTooEarly, bowelFailed, close, walk: text.walk }}
      >
        <div className={`grid gap-6 ${view === 'week' ? 'lg:grid-cols-2' : ''}`}>
          {perDog.map(({ dog, days, recorded }) => (
            <section key={dog.id} aria-labelledby={`dog-${dog.id}`} className={`${card} flex min-w-0 flex-col gap-3 max-sm:p-3`}>
              <div>
                <h2 id={`dog-${dog.id}`} className="text-lg font-semibold">
                  {dog.name}
                </h2>
                <p className={`${mutedText} text-sm`}>
                  {text.summary
                    .replace('{recorded}', String(recorded.length))
                    .replace('{noStool}', String(recorded.filter((counts) => !hasStool(counts)).length))
                    .replace('{noUrine}', String(recorded.filter((counts) => counts.urine === 0).length))}
                </p>
              </div>
              {walkTimes.length === 0 ? (
                <p className={`${mutedText} text-sm`}>{dictionary.schedule.noWalks}</p>
              ) : view === 'week' ? (
                <WeekTable days={days} text={text} />
              ) : (
                <MonthGraph days={days} top={top} text={text} />
              )}
            </section>
          ))}
        </div>
      </EntryDialog>
    </div>
  );
}
