import { addDays, addMonths, isoWeekNumber, parseDate, startOfWeek, today } from './calendar';

// The week or month a page shows, from its URL: ?view=week|month&date=YYYY-MM-DD.
// Used by the schedule and the bowel movements page.

export const periodViews = ['week', 'month'] as const;
export type PeriodView = (typeof periodViews)[number];
export type Period = { view: PeriodView; date: Date }; // date: any day in it

// Anything missing or invalid falls back to this week
export function readPeriod(query: Record<string, string | string[] | undefined>): Period {
  return {
    view: query.view === 'month' ? 'month' : 'week',
    date: parseDate(typeof query.date === 'string' ? query.date : undefined) ?? today(),
  };
}

// The same view, a number of weeks or months later (or earlier, if negative)
export function stepPeriod({ view, date }: Period, amount: number): Period {
  return { view, date: view === 'week' ? addDays(date, 7 * amount) : addMonths(date, amount) };
}

// "Week 51 · December 2026" or "December 2026"; weekNumber is "Week {number}"
export function periodTitle({ view, date }: Period, intlLocale: string, weekNumber: string): string {
  const monthYear = new Intl.DateTimeFormat(intlLocale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  if (view === 'month') return monthYear.format(date);
  // A week's Thursday decides its month
  return `${weekNumber.replace('{number}', String(isoWeekNumber(date)))} · ${monthYear.format(addDays(startOfWeek(date), 3))}`;
}
