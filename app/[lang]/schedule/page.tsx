import { cookies } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';
import { getMyRoles } from '@/lib/auth/my-role';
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
import { getBowelMovements, getDogs } from '@/lib/bowel-movements';
import { getAssignments, getUnavailable } from '@/lib/walk-assignments';
import { getScheduleUsers } from '@/lib/users';
import { getPhone } from '@/lib/profiles';
import { canManageWalkers, canReassignWalks, canRestoreWalkers, canSeeChangeLog } from '@/lib/roles';
import { getWalkTimes } from '@/lib/walk-times';
import { isWeekLayout, WEEK_LAYOUT_COOKIE } from '@/lib/week-layout';
import { signOut } from '../auth/sign-out/actions';
import { getDictionary, localeFromParams, type Dictionary } from '../dictionaries';
import { mutedText, page, segment, segmentGroup, smallButton as navButton } from '@/app/ui/styles';
import { userSwatchStyles } from '@/app/ui/user-color-styles';
import { ViewAsBar } from '@/app/ui/view-as/view-as-bar';
import { AssignPicker } from './assign';
import { pickPickerText } from './picker-text';
import { LayoutToggle } from './layout-toggle';
import { MonthView, WeekView } from './calendar-views';

type View = 'week' | 'month';

// A rounded link in the walkers row (outline colour and style added per use)
const walkerChip = 'flex items-center gap-2 rounded-full px-3 py-1 text-sm outline-1 hover:bg-gray-100 dark:hover:bg-white/5';

type SearchParams = Record<string, string | string[] | undefined>;

export default async function SchedulePage({ params, searchParams }: PageProps<'/[lang]/schedule'>) {
  const locale = await localeFromParams(params);
  const { schedule, viewAs, roles } = await getDictionary(locale);

  return (
    <div className={page}>
      {/* The session, the URL's view/date and the walk times are only known
          per request, so everything below renders at request time */}
      <Suspense fallback={<p className={`${mutedText} text-center`}>{schedule.loading}</p>}>
        <Schedule locale={locale} text={schedule} viewAsText={viewAs} roleNames={roles} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type ScheduleProps = {
  locale: Locale;
  text: Dictionary['schedule'];
  viewAsText: Dictionary['viewAs'];
  roleNames: Dictionary['roles'];
  searchParams: Promise<SearchParams>;
};

async function Schedule({ locale, text, viewAsText, roleNames, searchParams }: ScheduleProps) {
  const me = await requireUser(locale);

  // ?view=week|month&date=YYYY-MM-DD; anything else falls back to this week
  const query = await searchParams;
  const view: View = query.view === 'month' ? 'month' : 'week';
  const now = today();
  const date = parseDate(typeof query.date === 'string' ? query.date : undefined) ?? now;

  // How this browser lays out the week (saved by the layout buttons)
  const savedLayout = (await cookies()).get(WEEK_LAYOUT_COOKIE)?.value;
  const layout = isWeekLayout(savedLayout) ? savedLayout : 'auto';

  // The days on screen: one week, or the full weeks covering the month
  const days = view === 'week' ? weekDays(date) : monthWeeks(date).flat();
  const [walkTimes, assignments, unavailable, everyone, phone, myRoles, dogs, bowel] = await Promise.all([
    getWalkTimes(),
    getAssignments(days[0], days[days.length - 1]),
    getUnavailable(days[0], days[days.length - 1]),
    getScheduleUsers(),
    getPhone(me.id),
    getMyRoles(me.id),
    getDogs(),
    getBowelMovements(toISODate(days[0]), toISODate(days[days.length - 1])),
  ]);
  const role = myRoles.current;
  // Archived walkers aren't listed; the dialog only knows the ones who walked
  // a walk on screen
  const users = everyone.filter((user) => !user.archived);
  const archived = everyone.filter((user) => user.archived);
  const onScreen = new Set([...assignments.values()].flatMap((walk) => [walk.userId, walk.second?.userId]));
  const pickerUsers = everyone.filter((user) => !user.archived || onScreen.has(user.id));
  const slotText = { noWalks: text.noWalks, unassigned: text.unassigned, everyWeek: text.everyWeek, secondWanted: text.secondWanted };
  // Only the text the dialog needs is sent to the browser
  const pickerText = pickPickerText(text);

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
      <ViewAsBar roles={myRoles} text={viewAsText} roleNames={roleNames} />

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className={`${mutedText} text-sm font-medium`}>{text.title}</p>
          <h1 className="text-2xl/9 font-bold first-letter:uppercase">{title}</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {canSeeChangeLog(role) && (
            <Link className={navButton} href={`/${locale}/change-log`}>
              {text.changeLog}
            </Link>
          )}
          <Link className={navButton} href={`/${locale}/users/${me.id}`}>
            {text.myProfile}
          </Link>
          <form action={signOut}>
            <input type="hidden" name="lang" value={locale} />
            <button type="submit" className={navButton}>
              {text.signOut}
            </button>
          </form>
        </div>
      </header>

      {/* Accounts made before phone numbers were required have none yet */}
      {!phone && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
          {text.phoneMissing}{' '}
          <Link href={`/${locale}/users/${me.id}#edit`} className="font-semibold underline">
            {text.addPhone}
          </Link>
        </p>
      )}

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

        <div className="flex flex-wrap gap-2">
          {view === 'week' && (
            <LayoutToggle
              layout={layout}
              text={{
                layout: text.layout,
                layoutAuto: text.layoutAuto,
                layoutColumns: text.layoutColumns,
                layoutRows: text.layoutRows,
              }}
            />
          )}
          <div className={segmentGroup}>
            {(['week', 'month'] as const).map((option) => (
              <Link
                key={option}
                href={href(option, date)}
                aria-current={option === view ? 'page' : undefined}
                className={segment(option === view)}
              >
                {text[option]}
              </Link>
            ))}
          </div>
        </div>
      </nav>

      <AssignPicker
        users={pickerUsers}
        meId={me.id}
        canReassign={canReassignWalks(role)}
        dogs={dogs}
        bowel={bowel}
        today={toISODate(now)}
        text={pickerText}
      >
        {view === 'week' ? (
          <WeekView layout={layout} date={date} today={now} locale={intlLocale} walkTimes={walkTimes} assignments={assignments} unavailable={unavailable} text={slotText} />
        ) : (
          <MonthView date={date} today={now} locale={intlLocale} walkTimes={walkTimes} assignments={assignments} unavailable={unavailable} text={slotText} />
        )}
      </AssignPicker>

      {/* Everyone's colour, each linking to their profile */}
      <section aria-labelledby="walkers" className="flex flex-wrap items-center gap-2">
        <h2 id="walkers" className={`${mutedText} mr-1 text-sm font-medium`}>
          {text.walkers}
        </h2>
        {users.map((user) => (
          <Link
            key={user.id}
            href={`/${locale}/users/${user.id}`}
            // Dashed: hasn't signed up yet
            title={user.pending ? text.notSignedUp : undefined}
            className={`${walkerChip} ${
              user.pending
                ? 'outline-dashed outline-gray-400 dark:outline-gray-500'
                : 'outline-gray-300 dark:outline-white/10'
            }`}
          >
            <span aria-hidden className={`size-2.5 rounded-full ${userSwatchStyles[user.color]}`} />
            {user.name}
            {user.pending && <span className="sr-only"> ({text.notSignedUp})</span>}
          </Link>
        ))}
        {canManageWalkers(role) && (
          <Link href={`/${locale}/walkers/new`} className={`${walkerChip} font-semibold outline-gray-300 dark:outline-white/10`}>
            + {text.addWalker}
          </Link>
        )}
      </section>

      {/* Developers can open an archived walker's profile to bring them back */}
      {canRestoreWalkers(role) && archived.length > 0 && (
        <section aria-labelledby="archived" className="flex flex-wrap items-center gap-2">
          <h2 id="archived" className={`${mutedText} mr-1 text-sm font-medium`}>
            {text.archivedWalkers}
          </h2>
          {archived.map((user) => (
            <Link
              key={user.id}
              href={`/${locale}/users/${user.id}`}
              className={`${walkerChip} ${mutedText} outline-dashed outline-gray-300 dark:outline-white/10`}
            >
              {user.name}
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
