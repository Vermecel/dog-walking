import { sql } from './db';
import { ensureProfile } from './walk-assignments';

// Weekly walks and unavailability (see db/availability.sql). Weekdays are ISO
// numbers: 1 = Monday ... 7 = Sunday.

export type WeeklySlot = { weekday: number; walkTimeId: number; time: string };
export type WeeklyWalk = WeeklySlot & { partner: string | null }; // the other weekly walker, if any
export type UnavailabilityRule = WeeklySlot & { id: number };
export type UnavailableDate = { date: string; walkTimeId: number; time: string };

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

// 1. Weekly walks

export type AddWeeklyWalksResult = { ok: true } | { ok: false; code: 'weekly_walk_taken'; name: string; time: string } | { ok: false; code: 'unavailable_weekly' };

// Makes someone a weekly walker of these slots: the first walker where
// nobody walks yet, otherwise the second. Refused if two other people already
// walk one of them, or if they can't walk one of them every week.
export async function addWeeklyWalks(userId: string, weekday: number, walkTimeIds: number[]): Promise<AddWeeklyWalksResult> {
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
  await sql`
    INSERT INTO recurring_walks (weekday, walk_time_id, user_id, position)
    SELECT ${weekday}, t.id, ${userId}::uuid,
      CASE WHEN EXISTS (SELECT 1 FROM recurring_walks AS r WHERE r.weekday = ${weekday} AND r.walk_time_id = t.id AND r.position = 1)
        THEN 2 ELSE 1 END
    FROM unnest(${walkTimeIds}::int[]) AS t (id)
    ON CONFLICT DO NOTHING
  `;
  return { ok: true };
}

// Takes someone off a weekly walk. If they were the first walker, the second
// (if any) becomes the first.
export async function removeWeeklyWalk(userId: string, weekday: number, walkTimeId: number): Promise<boolean> {
  const [removed] = await sql.transaction([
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
// from fromDate on that now clash. A second walker on such a walk takes it
// over; otherwise the slot is open. Returns how many.
export async function addWeeklyUnavailability(userId: string, weekday: number, walkTimeIds: number[], fromDate: string): Promise<number> {
  await ensureProfile(userId);
  const [, released] = await sql.transaction([
    sql`
      INSERT INTO recurring_unavailability (user_id, weekday, walk_time_id)
      SELECT ${userId}::uuid, ${weekday}, id FROM unnest(${walkTimeIds}::int[]) AS id
      ON CONFLICT (user_id, weekday, walk_time_id) DO NOTHING
    `,
    sql`
      UPDATE walk_assignments SET
        user_id = CASE WHEN user_id = ${userId}::uuid THEN second_user_id ELSE user_id END,
        note = CASE WHEN user_id = ${userId}::uuid AND second_user_id IS NULL THEN NULL ELSE note END,
        second_user_id = NULL
      WHERE (user_id = ${userId}::uuid OR second_user_id = ${userId}::uuid) AND walk_date >= ${fromDate}::date
        AND EXTRACT(ISODOW FROM walk_date) = ${weekday} AND walk_time_id = ANY(${walkTimeIds}::int[])
      RETURNING 1
    `,
  ]);
  return released.length;
}

export async function removeWeeklyUnavailability(userId: string, ruleId: number): Promise<boolean> {
  const rows = await sql`DELETE FROM recurring_unavailability WHERE id = ${ruleId} AND user_id = ${userId}::uuid RETURNING 1`;
  return rows.length > 0;
}

// 3. Can't walk on a date

// Adds the dates, and takes the person off clashing walks they were assigned
// to (a second walker takes such a walk over; otherwise it's open). Returns
// how many.
export async function addUnavailableDate(userId: string, date: string, walkTimeIds: number[]): Promise<number> {
  await ensureProfile(userId);
  const [, released] = await sql.transaction([
    sql`
      INSERT INTO unavailable_dates (user_id, walk_date, walk_time_id)
      SELECT ${userId}::uuid, ${date}::date, id FROM unnest(${walkTimeIds}::int[]) AS id
      ON CONFLICT DO NOTHING
    `,
    sql`
      UPDATE walk_assignments SET
        user_id = CASE WHEN user_id = ${userId}::uuid THEN second_user_id ELSE user_id END,
        note = CASE WHEN user_id = ${userId}::uuid AND second_user_id IS NULL THEN NULL ELSE note END,
        second_user_id = NULL
      WHERE (user_id = ${userId}::uuid OR second_user_id = ${userId}::uuid) AND walk_date = ${date}::date AND walk_time_id = ANY(${walkTimeIds}::int[])
      RETURNING 1
    `,
  ]);
  return released.length;
}

export async function removeUnavailableDate(userId: string, date: string, walkTimeId: number): Promise<boolean> {
  const rows = await sql`
    DELETE FROM unavailable_dates
    WHERE user_id = ${userId}::uuid AND walk_date = ${date}::date AND walk_time_id = ${walkTimeId}
    RETURNING 1
  `;
  return rows.length > 0;
}
