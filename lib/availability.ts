import { sql } from './db';
import { ensureProfile } from './walk-assignments';

// Weekly walks and unavailability (see db/availability.sql). Weekdays are ISO
// numbers: 1 = Monday ... 7 = Sunday.

export type WeeklySlot = { weekday: number; walkTimeId: number; time: string };
export type UnavailabilityRule = WeeklySlot & { id: number; exceptions: string[] }; // upcoming exception dates
export type UnavailableDate = { date: string; walkTimeId: number; time: string };

export type Availability = {
  weeklyWalks: WeeklySlot[];
  weeklyUnavailable: UnavailabilityRule[];
  unavailableDates: UnavailableDate[]; // from fromDate on
};

// ISO weekday of a date (Date at midnight UTC, as in lib/calendar.ts)
export const isoWeekday = (date: Date) => ((date.getUTCDay() + 6) % 7) + 1;

export async function getAvailability(userId: string, fromDate: string): Promise<Availability> {
  const [weeklyWalks, weeklyUnavailable, unavailableDates] = await Promise.all([
    sql`
      SELECT r.weekday, r.walk_time_id AS "walkTimeId", to_char(t.walk_time, 'HH24:MI') AS time
      FROM recurring_walks AS r JOIN walk_times AS t ON t.id = r.walk_time_id
      WHERE r.user_id = ${userId}::uuid
      ORDER BY r.weekday, t.walk_time
    `,
    sql`
      SELECT r.id, r.weekday, r.walk_time_id AS "walkTimeId", to_char(t.walk_time, 'HH24:MI') AS time,
        COALESCE(
          (SELECT array_agg(to_char(e.walk_date, 'YYYY-MM-DD') ORDER BY e.walk_date)
           FROM unavailability_exceptions AS e WHERE e.rule_id = r.id AND e.walk_date >= ${fromDate}::date),
          '{}'
        ) AS exceptions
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
    weeklyWalks: weeklyWalks as WeeklySlot[],
    weeklyUnavailable: weeklyUnavailable as UnavailabilityRule[],
    unavailableDates: unavailableDates as UnavailableDate[],
  };
}

// 1. Weekly walks

export type AddWeeklyWalksResult = { ok: true } | { ok: false; code: 'weekly_walk_taken'; name: string; time: string } | { ok: false; code: 'unavailable_weekly' };

// Makes someone the weekly walker of these slots. Refused if another person
// already walks one of them, or if they can't walk one of them every week.
export async function addWeeklyWalks(userId: string, weekday: number, walkTimeIds: number[]): Promise<AddWeeklyWalksResult> {
  const [taken] = await sql`
    SELECT w.name, to_char(t.walk_time, 'HH24:MI') AS time
    FROM recurring_walks AS r
    JOIN walkers AS w ON w.id = r.user_id
    JOIN walk_times AS t ON t.id = r.walk_time_id
    WHERE r.weekday = ${weekday} AND r.walk_time_id = ANY(${walkTimeIds}::int[]) AND r.user_id <> ${userId}::uuid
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
  await sql`
    INSERT INTO recurring_walks (weekday, walk_time_id, user_id)
    SELECT ${weekday}, id, ${userId}::uuid FROM unnest(${walkTimeIds}::int[]) AS id
    ON CONFLICT (weekday, walk_time_id) DO NOTHING
  `;
  return { ok: true };
}

export async function removeWeeklyWalk(userId: string, weekday: number, walkTimeId: number): Promise<boolean> {
  const rows = await sql`
    DELETE FROM recurring_walks
    WHERE user_id = ${userId}::uuid AND weekday = ${weekday} AND walk_time_id = ${walkTimeId}
    RETURNING 1
  `;
  return rows.length > 0;
}

// 2. Can't walk every week (with exceptions)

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

// The rule's weekday, or null if the rule isn't this person's
export async function getRuleWeekday(userId: string, ruleId: number): Promise<number | null> {
  const [row] = await sql`SELECT weekday FROM recurring_unavailability WHERE id = ${ruleId} AND user_id = ${userId}::uuid`;
  return row ? row.weekday : null;
}

export async function addException(ruleId: number, date: string): Promise<void> {
  await sql`
    INSERT INTO unavailability_exceptions (rule_id, walk_date) VALUES (${ruleId}, ${date}::date)
    ON CONFLICT DO NOTHING
  `;
}

export async function removeException(userId: string, ruleId: number, date: string): Promise<boolean> {
  const rows = await sql`
    DELETE FROM unavailability_exceptions AS e USING recurring_unavailability AS r
    WHERE e.rule_id = r.id AND r.id = ${ruleId} AND r.user_id = ${userId}::uuid AND e.walk_date = ${date}::date
    RETURNING 1
  `;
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
