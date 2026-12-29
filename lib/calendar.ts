// Calendar date arithmetic. Dates are plain days ("2026-12-17"), held as Date
// objects at midnight UTC so that time zones and daylight saving never shift a
// day. Weeks start on Monday.

const DAY_MS = 24 * 60 * 60 * 1000;

// "2026-12-17" -> Date, or null if it isn't a real date
export function parseDate(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || toISODate(date) !== value ? null : date;
}

// Date -> "2026-12-17"
export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Today's date in the given time zone
export function today(timeZone = 'Europe/Amsterdam'): Date {
  // en-CA formats dates as YYYY-MM-DD
  const value = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  return parseDate(value)!;
}

// The current date and time in the given time zone: "2026-12-17 14:05"
export function localNow(timeZone = 'Europe/Amsterdam'): string {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date());
  return `${toISODate(today(timeZone))} ${time}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

// Same day of the month, clamped to the month's last day (31 Jan + 1 -> 28/29 Feb)
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getTime() === b.getTime();
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth();
}

// The Monday on or before the date
export function startOfWeek(date: Date): Date {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7; // getUTCDay: Sunday = 0
  return addDays(date, -daysSinceMonday);
}

// Monday to Sunday of the date's week
export function weekDays(date: Date): Date[] {
  const monday = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// The weeks (Monday to Sunday) covering the date's month, including the days
// of the previous and next month needed to fill the first and last week
export function monthWeeks(date: Date): Date[][] {
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  const weeks: Date[][] = [];
  for (let monday = startOfWeek(first); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(weekDays(monday));
  }
  return weeks;
}

// ISO 8601 week number (1-53), as used in the Netherlands
export function isoWeekNumber(date: Date): number {
  const thursday = addDays(startOfWeek(date), 3); // the week belongs to its Thursday's year
  const firstOfYear = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - firstOfYear) / DAY_MS / 7) + 1;
}
