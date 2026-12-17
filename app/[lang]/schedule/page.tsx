import Link from 'next/link';
import { Suspense } from 'react';
import { requireUser } from '@/lib/auth/require-user';
import {
  addDays,
  addMonths,
  isoWeekNumber,
  monthWeeks,
  parseDate,
  startOfWeek,
  toISODate,
  today,
  weekDays,
} from '@/lib/calendar';
import type { Locale } from '@/lib/i18n';
import { getAssignments } from '@/lib/walk-assignments';
import { getScheduleUsers } from '@/lib/users';
import { getWalkTimes } from '@/lib/walk-times';
import { signOut } from '../auth/sign-out/actions';
import { getDictionary, localeFromParams, type Dictionary } from '../dictionaries';
import { mutedText, page } from '@/app/ui/styles';
import { AssignPicker } from './assign';
import { MonthView, WeekView } from './calendar-views';

type View = 'week' | 'month';

// Small outlined buttons: previous/today/next and sign out
const navButton =
  'rounded-md px-3 py-1.5 text-sm/6 font-semibold outline-1 outline-gray-300 hover:bg-gray-100 dark:outline-white/10 dark:hover:bg-white/5';

type SearchParams = Record<string, string | string[] | undefined>;

export default async function SchedulePage({ params, searchParams }: PageProps<'/[lang]/schedule'>) {
  const locale = await localeFromParams(params);
  const { schedule } = await getDictionary(locale);

  return (
    <div className={page}>
      {/* The session, the URL's view/date and the walk times are only known
          per request, so everything below renders at request time */}
      <Suspense fallback={<p className={`${mutedText} text-center`}>{schedule.loading}</p>}>
        <Schedule locale={locale} text={schedule} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type ScheduleProps = {
  locale: Locale;
  text: Dictionary['schedule'];
  searchParams: Promise<SearchParams>;
};

async function Schedule({ locale, text, searchParams }: ScheduleProps) {
  await requireUser(locale);

  // ?view=week|month&date=YYYY-MM-DD; anything else falls back to this week
  const query = await searchParams;
  const view: View = query.view === 'month' ? 'month' : 'week';
  const now = today();
  const date = parseDate(typeof query.date === 'string' ? query.date : undefined) ?? now;

  // The days on screen: one week, or the full weeks covering the month
  const days = view === 'week' ? weekDays(date) : monthWeeks(date).flat();
  const [walkTimes, assignments, users] = await Promise.all([
    getWalkTimes(),
    getAssignments(days[0], days[days.length - 1]),
    getScheduleUsers(),
  ]);
  const slotText = { noWalks: text.noWalks, unassigned: text.unassigned };
  const { pickTitle, unassigned, cancel, saveFailed } = text;
  const pickerText = { pickTitle, unassigned, cancel, saveFailed }; // only what the browser needs

  const intlLocale = locale === 'nl' ? 'nl-NL' : 'en-GB';
  const monthYear = new Intl.DateTimeFormat(intlLocale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(view === 'week' ? addDays(startOfWeek(date), 3) : date); // a week's Thursday decides its month

  const title =
    view === 'week'
      ? `${text.weekNumber.replace('{number}', String(isoWeekNumber(date)))} · ${monthYear}`
      : monthYear;

  const step = (amount: number) => (view === 'week' ? addDays(date, 7 * amount) : addMonths(date, amount));
  const href = (newView: View, newDate: Date) =>
    `/${locale}/schedule?view=${newView}&date=${toISODate(newDate)}`;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className={`${mutedText} text-sm font-medium`}>{text.title}</p>
          <h1 className="text-2xl/9 font-bold first-letter:uppercase">{title}</h1>
        </div>

        <form action={signOut}>
          <input type="hidden" name="lang" value={locale} />
          <button type="submit" className={navButton}>
            {text.signOut}
          </button>
        </form>
      </header>

      <nav className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Link className={navButton} href={href(view, step(-1))} aria-label={text.previous}>
            ‹
          </Link>
          <Link className={navButton} href={href(view, now)}>
            {text.today}
          </Link>
          <Link className={navButton} href={href(view, step(1))} aria-label={text.next}>
            ›
          </Link>
        </div>

        <div className="flex rounded-md outline-1 outline-gray-300 dark:outline-white/10">
          {(['week', 'month'] as const).map((option) => (
            <Link
              key={option}
              href={href(option, date)}
              aria-current={option === view ? 'page' : undefined}
              className={`px-3 py-1.5 text-sm/6 font-semibold first:rounded-l-md last:rounded-r-md ${
                option === view
                  ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                  : 'hover:bg-gray-100 dark:hover:bg-white/5'
              }`}
            >
              {text[option]}
            </Link>
          ))}
        </div>
      </nav>

      <AssignPicker users={users} text={pickerText}>
        {view === 'week' ? (
          <WeekView date={date} today={now} locale={intlLocale} walkTimes={walkTimes} assignments={assignments} text={slotText} />
        ) : (
          <MonthView date={date} today={now} locale={intlLocale} walkTimes={walkTimes} assignments={assignments} text={slotText} />
        )}
      </AssignPicker>
    </div>
  );
}
