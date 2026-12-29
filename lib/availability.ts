import { sql, transactionAs } from './db';
import { localNow } from './calendar';
import { ensureProfile } from './profiles';
import { keepPastWeeklyWalks } from './walk-assignments';

// Weekly walks and unavailability (see db/availability.sql). Weekdays are ISO
// numbers: 1 = Monday ... 7 = Sunday. actorId is the signed-in user making a
// change, for the change log.

export type WeeklySlot = { weekday: number; walkTimeId: number; time: string };
export type WeeklyWalk = WeeklySlot & { partner: string | null }; // the other weekly walker, if any
export type UnavailabilityRule = WeeklySlot & { id: number };
export type UnavailableDate = { date: string; walkTimeId: number; time: string };

// One end of a period: a walk time on a date
export type PeriodEnd = { date: string; walkTimeId: number };
// The longest period that can be added at once, in days
export const MAX_PERIOD_DAYS = 366;

export type Availability = {
  weeklyWalks: WeeklyWalk[];
  weeklyUnavailable: UnavailabilityRule[];
  unavailableDates: UnavailableDate[]; // from fromDate on
};

// ISO weekday of a date (Date at midnight UTC, as in lib/calendar.ts)
export const isoWeekday = (date: Date) => ((date.getUTCDay() + 6) % 7) + 1;

export async function getAvailability(userId: string, fromDate: string): Promise<Availability> {
  const [weeklyWalks, weeklyUnavailable, unavailableDates] = await Promise.all([
    sql`
      SELECT r.weekday, r.walk_time_id AS "walkTimeId", to_char(t.walk_time, 'HH24:MI') AS time, w.name AS partner
      FROM recurring_walks AS r
      JOIN walk_times AS t ON t.id = r.walk_time_id
      LEFT JOIN recurring_walks AS other
        ON other.weekday = r.weekday AND other.walk_time_id = r.walk_time_id AND other.user_id <> r.user_id
      LEFT JOIN walkers AS w ON w.id = other.user_id
      WHERE r.user_id = ${userId}::uuid
      ORDER BY r.weekday, t.walk_time
    `,
    sql`
      SELECT r.id, r.weekday, r.walk_time_id AS "walkTimeId", to_char(t.walk_time, 'HH24:MI') AS time
      FROM recurring_unavailability AS r JOIN walk_times AS t ON t.id = r.walk_time_id
      WHERE r.user_id = ${userId}::uuid
      ORDER BY r.weekday, t.walk_time
    `,
    sql`
      SELECT to_char(u.walk_date, 'YYYY-MM-DD') AS date, u.walk_time_id AS "walkTimeId", to_char(t.walk_time, 'HH24:MI') AS time
      FROM unavailable_dates AS u JOIN walk_times AS t ON t.id = u.walk_time_id
      WHERE u.user_id = ${userId}::uuid AND u.walk_date >= ${fromDate}::date
      ORDER BY u.walk_date, t.walk_time
    `,
  ]);
  return {
    weeklyWalks: weeklyWalks as WeeklyWalk[],
    weeklyUnavailable: weeklyUnavailable as UnavailabilityRule[],
    unavailableDates: unavailableDates as UnavailableDate[],
  };
}

// Joins unavailable dates into periods: runs in which every walk is one they
// can't do, however they were entered. Both lists must be in time order.
export function groupIntoPeriods(dates: UnavailableDate[], walkTimes: { id: number }[]): UnavailableDate[][] {
  // Numbers every walk in order, so the walk after one has the next number
  const place = new Map(walkTimes.map((walk, index) => [walk.id, index]));
  const number = (slot: UnavailableDate) =>
    (Date.parse(slot.date) / (24 * 60 * 60 * 1000)) * walkTimes.length + place.get(slot.walkTimeId)!;

  const periods: UnavailableDate[][] = [];
  for (const slot of dates) {
    const current = periods.at(-1);
    if (current && number(slot) === number(current.at(-1)!) + 1) current.push(slot);
    else periods.push([slot]);
  }
  return periods;
}

// 1. Weekly walks

export type AddWeeklyWalksResult = { ok: true } | { ok: false; code: 'weekly_walk_taken'; name: string; time: string } | { ok: false; code: 'unavailable_weekly' };

// Makes someone a weekly walker of these slots: the first walker where
// nobody walks yet, otherwise the second. Refused if two other people already
// walk one of them, or if they can't walk one of them every week.
export async function addWeeklyWalks(actorId: string, userId: string, weekday: number, walkTimeIds: number[]): Promise<AddWeeklyWalksResult> {
  const [taken] = await sql`
    SELECT string_agg(w.name, ' & ' ORDER BY r.position) AS name, to_char(t.walk_time, 'HH24:MI') AS time
    FROM recurring_walks AS r
    JOIN walkers AS w ON w.id = r.user_id
    JOIN walk_times AS t ON t.id = r.walk_time_id
    WHERE r.weekday = ${weekday} AND r.walk_time_id = ANY(${walkTimeIds}::int[])
    GROUP BY t.walk_time
    HAVING count(*) >= 2 AND NOT bool_or(r.user_id = ${userId}::uuid)
    ORDER BY t.walk_time
    LIMIT 1
  `;
  if (taken) return { ok: false, code: 'weekly_walk_taken', name: taken.name, time: taken.time };

  const [clash] = await sql`
    SELECT 1 FROM recurring_unavailability
    WHERE user_id = ${userId}::uuid AND weekday = ${weekday} AND walk_time_id = ANY(${walkTimeIds}::int[])
  `;
  if (clash) return { ok: false, code: 'unavailable_weekly' };

  await ensureProfile(userId);
  // ON CONFLICT: someone else took the spot at the same moment, or they
  // already walk it
  await transactionAs(actorId, [
    sql`
      INSERT INTO recurring_walks (weekday, walk_time_id, user_id, position)
      SELECT ${weekday}, t.id, ${userId}::uuid,
        CASE WHEN EXISTS (SELECT 1 FROM recurring_walks AS r WHERE r.weekday = ${weekday} AND r.walk_time_id = t.id AND r.position = 1)
          THEN 2 ELSE 1 END
      FROM unnest(${walkTimeIds}::int[]) AS t (id)
      ON CONFLICT DO NOTHING
    `,
  ]);
  return { ok: true };
}

// Takes someone off a weekly walk; the ones up to now stay. If they were the first walker, the second
// (if any) becomes the first.
export async function removeWeeklyWalk(actorId: string, userId: string, weekday: number, walkTimeId: number): Promise<boolean> {
  const [, removed] = await transactionAs(actorId, [
    keepPastWeeklyWalks(sql`${userId}::uuid`, localNow(), { weekday, walkTimeIds: [walkTimeId] }),
    sql`
      DELETE FROM recurring_walks
      WHERE user_id = ${userId}::uuid AND weekday = ${weekday} AND walk_time_id = ${walkTimeId}
      RETURNING 1
    `,
    sql`
      UPDATE recurring_walks SET position = 1
      WHERE weekday = ${weekday} AND walk_time_id = ${walkTimeId} AND position = 2
        AND NOT EXISTS (
          SELECT 1 FROM recurring_walks AS r WHERE r.weekday = ${weekday} AND r.walk_time_id = ${walkTimeId} AND r.position = 1
        )
    `,
  ]);
  return removed.length > 0;
}

// 2. Usually can't walk (every week); assigning them a walk overrides it

// Adds the rules, and takes the person off the walks they were assigned to
// from now on that clash. A second walker on such a walk takes it over;
// otherwise the slot is open. Walks up to now stay as they were. Returns how
// many they were taken off.
export async function addWeeklyUnavailability(actorId: string, userId: string, weekday: number, walkTimeIds: number[]): Promise<number> {
  await ensureProfile(userId);
  const now = localNow();
  const [, , released] = await transactionAs(actorId, [
    keepPastWeeklyWalks(sql`${userId}::uuid`, now, { weekday, walkTimeIds }),
    sql`
      INSERT INTO recurring_unavailability (user_id, weekday, walk_time_id)
      SELECT ${userId}::uuid, ${weekday}, id FROM unnest(${walkTimeIds}::int[]) AS id
      ON CONFLICT (user_id, weekday, walk_time_id) DO NOTHING
    `,
    sql`
      UPDATE walk_assignments AS a SET
        user_id = CASE WHEN a.user_id = ${userId}::uuid THEN a.second_user_id ELSE a.user_id END,
        note = CASE WHEN a.user_id = ${userId}::uuid AND a.second_user_id IS NULL THEN NULL ELSE a.note END,
        second_user_id = NULL
      FROM walk_times AS t
      WHERE t.id = a.walk_time_id AND a.walk_date + t.walk_time > ${now}::timestamp
        AND (a.user_id = ${userId}::uuid OR a.second_user_id = ${userId}::uuid)
        AND EXTRACT(ISODOW FROM a.walk_date) = ${weekday} AND a.walk_time_id = ANY(${walkTimeIds}::int[])
      RETURNING 1
    `,
  ], 'unavailable');
  return released.length;
}

export async function removeWeeklyUnavailability(actorId: string, userId: string, ruleId: number): Promise<boolean> {
  const [rows] = await transactionAs(actorId, [
    sql`DELETE FROM recurring_unavailability WHERE id = ${ruleId} AND user_id = ${userId}::uuid RETURNING 1`,
  ]);
  return rows.length > 0;
}

// 3. Can't walk on a date

// Takes the person off the walks they were assigned to from first to last
// that they can't walk now (a second walker takes such a walk over; otherwise
// it's open). Run it right after adding to unavailable_dates.
const releaseUnavailableWalks = (userId: string, first: string, last: string) => sql`
  UPDATE walk_assignments AS a SET
    user_id = CASE WHEN a.user_id = ${userId}::uuid THEN a.second_user_id ELSE a.user_id END,
    note = CASE WHEN a.user_id = ${userId}::uuid AND a.second_user_id IS NULL THEN NULL ELSE a.note END,
    second_user_id = NULL
  FROM unavailable_dates AS u
  WHERE u.user_id = ${userId}::uuid AND u.walk_date = a.walk_date AND u.walk_time_id = a.walk_time_id
    AND (a.user_id = ${userId}::uuid OR a.second_user_id = ${userId}::uuid)
    AND a.walk_date BETWEEN ${first}::date AND ${last}::date
  RETURNING 1
`;

// Adds walk times on one date. Returns how many walks they were taken off.
export async function addUnavailableDate(actorId: string, userId: string, date: string, walkTimeIds: number[]): Promise<number> {
  await ensureProfile(userId);
  const [, released] = await transactionAs(actorId, [
    sql`
      INSERT INTO unavailable_dates (user_id, walk_date, walk_time_id)
      SELECT ${userId}::uuid, ${date}::date, id FROM unnest(${walkTimeIds}::int[]) AS id
      ON CONFLICT DO NOTHING
    `,
    releaseUnavailableWalks(userId, date, date),
  ], 'unavailable');
  return released.length;
}

// Adds every walk from first to last (both included), e.g. a vacation.
// Returns how many walks they were taken off.
export async function addUnavailablePeriod(actorId: string, userId: string, first: PeriodEnd, last: PeriodEnd): Promise<number> {
  await ensureProfile(userId);
  const [, released] = await transactionAs(actorId, [
    sql`
      INSERT INTO unavailable_dates (user_id, walk_date, walk_time_id)
      SELECT ${userId}::uuid, g.day::date, t.id
      FROM generate_series(${first.date}::date, ${last.date}::date, interval '1 day') AS g (day)
      CROSS JOIN walk_times AS t
      WHERE (g.day::date, t.walk_time) >= (${first.date}::date, (SELECT walk_time FROM walk_times WHERE id = ${first.walkTimeId}))
        AND (g.day::date, t.walk_time) <= (${last.date}::date, (SELECT walk_time FROM walk_times WHERE id = ${last.walkTimeId}))
      ON CONFLICT DO NOTHING
    `,
    releaseUnavailableWalks(userId, first.date, last.date),
  ], 'unavailable');
  return released.length;
}

// Removes every walk from first to last (both included); the same one twice
// removes just that one
export async function removeUnavailablePeriod(actorId: string, userId: string, first: PeriodEnd, last: PeriodEnd): Promise<void> {
  await transactionAs(actorId, [
    sql`
      DELETE FROM unavailable_dates AS u USING walk_times AS t
      WHERE t.id = u.walk_time_id AND u.user_id = ${userId}::uuid
        AND (u.walk_date, t.walk_time) >= (${first.date}::date, (SELECT walk_time FROM walk_times WHERE id = ${first.walkTimeId}))
        AND (u.walk_date, t.walk_time) <= (${last.date}::date, (SELECT walk_time FROM walk_times WHERE id = ${last.walkTimeId}))
    `,
  ]);
}
