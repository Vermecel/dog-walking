import { isSameDay, isSameMonth, monthWeeks, toISODate, weekDays } from '@/lib/calendar';
import { slotKey, type Assignments, type Unavailable } from '@/lib/walk-assignments';
import type { WalkTime } from '@/lib/walk-times';
import { WalkSlot } from './assign';
import { unassignedStyle, userFillStyles } from '@/app/ui/user-color-styles';

type SlotText = { noWalks: string; unassigned: string; everyWeek: string };

type ViewProps = {
  date: Date; // any day in the week or month to show
  today: Date;
  locale: string; // for day and month names, e.g. "nl-NL"
  walkTimes: WalkTime[]; // the same list for every day, earliest first
  assignments: Assignments; // who walks which slot, for the days on screen
  unavailable: Unavailable; // who can't walk which slot
  text: SlotText;
};

const dayCell = 'rounded-lg bg-white outline-1 outline-gray-200 dark:bg-white/5 dark:outline-white/10';
const todayCell = 'outline-2 outline-indigo-500';

// Seven columns, Monday to Sunday, each listing that day's walks top to bottom
export function WeekView({ date, today, locale, walkTimes, assignments, unavailable, text }: ViewProps) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fullDay = fullDayFormat(locale);

  return (
    <div className="overflow-x-auto">
      <ol className="grid min-w-3xl grid-cols-7 gap-2">
        {weekDays(date).map((day) => (
          <li key={toISODate(day)} className={`${dayCell} ${isSameDay(day, today) ? todayCell : ''} flex flex-col gap-3 p-3`}>
            <time dateTime={toISODate(day)} className="flex flex-col">
              <span className="text-xs font-semibold text-gray-500 uppercase dark:text-gray-400">
                {weekday.format(day)}
              </span>
              <span className="text-sm font-semibold">{dayMonth.format(day)}</span>
            </time>
            <WalkList day={day} dayLabel={fullDay.format(day)} walkTimes={walkTimes} assignments={assignments} unavailable={unavailable} text={text} />
          </li>
        ))}
      </ol>
    </div>
  );
}

// A month grid (Monday to Sunday rows); each day lists its walks top to bottom
export function MonthView({ date, today, locale, walkTimes, assignments, unavailable, text }: ViewProps) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const fullDay = fullDayFormat(locale);

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-3xl grid-cols-7 gap-2">
        {/* Weekday names: Monday to Sunday of any week */}
        {weekDays(date).map((day) => (
          <div key={day.getUTCDay()} className="px-2 text-xs font-semibold text-gray-500 uppercase dark:text-gray-400">
            {weekday.format(day)}
          </div>
        ))}

        {monthWeeks(date).flat().map((day) => (
          <div
            key={toISODate(day)}
            className={`${dayCell} ${isSameDay(day, today) ? todayCell : ''} ${
              isSameMonth(day, date) ? '' : 'opacity-40'
            } flex min-h-28 flex-col gap-1.5 p-2`}
          >
            <time dateTime={toISODate(day)} className="text-sm font-semibold">
              {day.getUTCDate()}
            </time>
            <WalkList day={day} dayLabel={fullDay.format(day)} walkTimes={walkTimes} assignments={assignments} unavailable={unavailable} text={text} compact />
          </div>
        ))}
      </div>
    </div>
  );
}

// "Friday 18 December", for the assign dialog's title
function fullDayFormat(locale: string) {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

type WalkListProps = {
  day: Date;
  dayLabel: string;
  walkTimes: WalkTime[];
  assignments: Assignments;
  unavailable: Unavailable;
  text: SlotText;
  compact?: boolean; // month view: smaller blocks
};

// One day's walks as blocks, in time order from top to bottom, each in the
// colour of the person assigned to it (grey when nobody is). Click one to
// change who walks it.
function WalkList({ day, dayLabel, walkTimes, assignments, unavailable, text, compact = false }: WalkListProps) {
  if (walkTimes.length === 0) {
    return <p className="text-xs text-gray-500 dark:text-gray-400">{text.noWalks}</p>;
  }

  return (
    <ol className={`flex flex-col ${compact ? 'gap-1' : 'gap-2'}`}>
      {walkTimes.map((walk) => {
        const key = slotKey(day, walk.id);
        const assignee = assignments.get(key);
        const name = assignee?.name ?? text.unassigned;
        const weekly = assignee?.weekly ? ` (${text.everyWeek})` : '';

        return (
          // Hover text: time, name and the full note (blocks may cut it short)
          <li key={walk.id} title={[`${walk.time} · ${name}${weekly}`, assignee?.note].filter(Boolean).join('\n')}>
            <WalkSlot
              slot={{
                date: toISODate(day),
                dayLabel,
                walkTimeId: walk.id,
                time: walk.time,
                assigneeId: assignee?.userId ?? null,
                note: assignee?.note ?? null,
                unavailableIds: unavailable.get(key) ?? [],
              }}
              className={`rounded-md border-l-4 ${assignee ? userFillStyles[assignee.color] : unassignedStyle} ${
                compact ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1.5 text-sm'
              }`}
            >
              <span className={compact ? 'flex gap-1.5' : 'flex flex-col'}>
                <time className="font-semibold tabular-nums">{walk.time}</time>
                <span className="flex min-w-0 gap-1">
                  {/* Weekly walker (not assigned for this date): marked before
                      the name, so a cut-off name never hides it */}
                  {assignee?.weekly && <span aria-hidden="true">↻</span>}
                  <span className={`truncate ${assignee ? 'font-medium' : 'italic'}`}>{name}</span>
                  {assignee?.weekly && <span className="sr-only">{weekly}</span>}
                </span>
                {/* Month view: just a marker that there's a note */}
                {compact && assignee?.note && <span aria-hidden="true">✎</span>}
              </span>
              {/* Week view: the note, up to three lines, line breaks kept. React
                  shows it as plain text, so any HTML in it is never run. */}
              {!compact && assignee?.note && (
                <span className="mt-0.5 line-clamp-3 block text-xs break-words whitespace-pre-line">{assignee.note}</span>
              )}
            </WalkSlot>
          </li>
        );
      })}
    </ol>
  );
}
