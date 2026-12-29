import { isSameDay, isSameMonth, monthWeeks, toISODate, weekDays } from '@/lib/calendar';
import { slotKey, type Assignments, type Unavailable } from '@/lib/walk-assignments';
import type { WalkTime } from '@/lib/walk-times';
import type { WeekLayout } from '@/lib/week-layout';
import { WalkSlot } from './assign';
import { unassignedStyle, userFillStyles } from '@/app/ui/user-color-styles';

type SlotText = { noWalks: string; unassigned: string; everyWeek: string; secondWanted: string };

type ViewProps = {
  date: Date; // any day in the week or month to show
  today: Date;
  locale: string; // for day and month names, e.g. "nl-NL"
  walkTimes: WalkTime[]; // the same list for every day, earliest first
  assignments: Assignments; // who walks which slot, for the days on screen
  unavailable: Unavailable; // who can't walk which slot
  text: SlotText;
};

// A day's box. Each day gets one of the two outlines, never both: the dark
// colour of the normal one would override today's. Today's is drawn inside the
// box, so a schedule that scrolls sideways doesn't cut it off at the edges.
const dayCell = 'rounded-lg bg-white dark:bg-white/5';
const normalOutline = 'outline-1 outline-gray-200 dark:outline-white/10';
const todayOutline = 'outline-2 -outline-offset-2 outline-indigo-500 dark:outline-indigo-400';

// A schedule wider than the screen scrolls sideways within itself. relative
// keeps absolutely positioned content (the screen-reader-only text) inside it
// too; without it, that text sticks out of the page on the right, and phones
// then zoom out the whole page to fit it.
const scrollsSideways = 'relative overflow-x-auto';

// Below each other: each day's walks fill a row, wrapping as needed. 9rem
// leaves room for the time in half a walk (two walkers).
const walksInRows = 'grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2';

// The week view's layouts (lib/week-layout.ts). 66rem is the narrowest
// schedule where half a walk still fits its time; narrower, 'auto' puts the
// days below each other. It's a container query, so it follows the width
// the schedule actually has, not the window's.
const weekLayoutStyles: Record<WeekLayout, { wrapper: string; days: string; walks: string }> = {
  auto: {
    wrapper: '@container',
    days: 'flex flex-col gap-2 @min-[66rem]:grid @min-[66rem]:grid-cols-7',
    walks: `${walksInRows} @min-[66rem]:flex @min-[66rem]:flex-col`,
  },
  // Always side by side: scrolls sideways when the screen is too narrow
  columns: { wrapper: scrollsSideways, days: 'grid min-w-[66rem] grid-cols-7 gap-2', walks: 'flex flex-col gap-2' },
  rows: { wrapper: '', days: 'flex flex-col gap-2', walks: walksInRows },
};

// Monday to Sunday: side by side, or below each other (see weekLayoutStyles)
export function WeekView({ layout, date, today, locale, walkTimes, assignments, unavailable, text }: ViewProps & { layout: WeekLayout }) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fullDay = fullDayFormat(locale);
  const styles = weekLayoutStyles[layout];

  return (
    <div className={styles.wrapper}>
      <ol className={styles.days}>
        {weekDays(date).map((day) => (
          <li key={toISODate(day)} className={`${dayCell} ${isSameDay(day, today) ? todayOutline : normalOutline} flex flex-col gap-3 p-3`}>
            <time dateTime={toISODate(day)} className="flex flex-col">
              <span className="text-xs font-semibold text-gray-500 uppercase dark:text-gray-400">
                {weekday.format(day)}
              </span>
              <span className="text-sm font-semibold">{dayMonth.format(day)}</span>
            </time>
            <WalkList
              day={day}
              dayLabel={fullDay.format(day)}
              walkTimes={walkTimes}
              assignments={assignments}
              unavailable={unavailable}
              text={text}
              listClassName={styles.walks}
            />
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
    <div className={scrollsSideways}>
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
            className={`${dayCell} ${isSameDay(day, today) ? todayOutline : normalOutline} ${
              isSameMonth(day, date) ? '' : 'opacity-40'
            } flex min-h-28 flex-col gap-1.5 p-2`}
          >
            <time dateTime={toISODate(day)} className="text-sm font-semibold">
              {day.getUTCDate()}
            </time>
            <WalkList
              day={day}
              dayLabel={fullDay.format(day)}
              walkTimes={walkTimes}
              assignments={assignments}
              unavailable={unavailable}
              text={text}
              listClassName="flex flex-col gap-1"
              compact
            />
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
  listClassName: string; // how the walks are arranged
  compact?: boolean; // month view: smaller blocks
};

// One day's walks as blocks, in time order, each in the colour of the person
// assigned to it (grey when nobody is). A walk with two walkers is two blocks
// side by side, one in each walker's colour. Click one to change who walks it.
function WalkList({ day, dayLabel, walkTimes, assignments, unavailable, text, listClassName, compact = false }: WalkListProps) {
  if (walkTimes.length === 0) {
    return <p className="text-xs text-gray-500 dark:text-gray-400">{text.noWalks}</p>;
  }

  const size = compact ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1.5 text-sm';

  return (
    <ol className={listClassName}>
      {walkTimes.map((walk) => {
        const key = slotKey(day, walk.id);
        const assignee = assignments.get(key);
        const name = assignee?.name ?? text.unassigned;
        const second = assignee?.second ?? null;
        // Nobody walks with someone who wants a second walker: an open spot
        // is shown next to them
        const openSecond = !second && !!assignee?.wantsSecond;
        const names = second ? `${name} & ${second.name}` : openSecond ? `${name} (${text.secondWanted})` : name;
        const weekly = assignee?.weekly ? ` (${text.everyWeek})` : '';

        // Week view: the note, up to three lines, line breaks kept. React
        // shows it as plain text, so any HTML in it is never run.
        const note = !compact && assignee?.note && (
          <span className="mt-0.5 line-clamp-3 block text-xs break-words whitespace-pre-line">{assignee.note}</span>
        );

        // The time and the (first) walker
        const firstWalker = (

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
        );

        return (
          // Hover text: time, names and the full note (blocks may cut it short)
          <li key={walk.id} title={[`${walk.time} · ${names}${weekly}`, assignee?.note].filter(Boolean).join('\n')}>
            <WalkSlot
              slot={{
                date: toISODate(day),
                dayLabel,
                walkTimeId: walk.id,
                time: walk.time,
                assigneeId: assignee?.userId ?? null,
                secondId: second?.userId ?? null,
                note: assignee?.note ?? null,
                unavailableIds: unavailable.get(key)?.dates ?? [],
                usuallyUnavailableIds: unavailable.get(key)?.weekly ?? [],
              }}
              className={
                assignee && (second || openSecond)
                  ? 'flex flex-col gap-0.5 rounded-md'
                  : `rounded-md border-l-4 ${assignee ? userFillStyles[assignee.color] : unassignedStyle} ${size}`
              }
            >
              {assignee && (second || openSecond) ? (
                <>
                  {/* Two walkers: the time and first walker on the left, the
                      second walker on the right, each in their own colour.
                      An open second spot is grey with a dashed edge. */}
                  <span className="flex gap-0.5">
                    <span className={`min-w-0 flex-1 overflow-hidden rounded-md border-l-4 ${userFillStyles[assignee.color]} ${size}`}>
                      {firstWalker}
                    </span>
                    <span
                      className={`min-w-0 flex-1 overflow-hidden rounded-md border-l-4 ${second ? userFillStyles[second.color] : unassignedStyle} ${size}`}
                    >
                      <span className={compact ? 'flex' : 'flex flex-col'}>
                        {/* An invisible copy of the time puts both names on one line */}
                        {!compact && (
                          <span aria-hidden="true" className="invisible font-semibold tabular-nums">
                            {walk.time}
                          </span>
                        )}
                        <span className="flex min-w-0 gap-1">
                          {/* Both walkers are weekly ones: marked here too
                              (screen readers already heard "every week") */}
                          {second && assignee.weekly && <span aria-hidden="true">↻</span>}
                          {second ? (
                            <span className="truncate font-medium">
                              <span className="sr-only">& </span>
                              {second.name}
                            </span>
                          ) : (
                            <span className="truncate italic">
                              <span className="sr-only">({text.secondWanted}) </span>
                              <span aria-hidden="true">{text.unassigned}</span>
                            </span>
                          )}
                        </span>
                      </span>
                    </span>
                  </span>
                  {/* The note belongs to the walk: a strip under both blocks,
                      as half a block is too narrow for it */}
                  {note && (
                    <span className="rounded-md bg-gray-100 px-2 py-0.5 text-gray-700 dark:bg-white/5 dark:text-gray-300">{note}</span>
                  )}
                </>
              ) : (
                <>
                  {firstWalker}
                  {note}
                </>
              )}
            </WalkSlot>
          </li>
        );
      })}
    </ol>
  );
}
