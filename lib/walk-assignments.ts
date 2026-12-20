import { toISODate } from './calendar';
import { sql } from './db';
import { userColorOrFallback, type UserColor } from './user-colors';

export type Walker = { userId: string; name: string; color: UserColor };

// Who walks a given slot (see db/walk_assignments.sql and db/availability.sql)
export type Assignment = Walker & {
  second: Walker | null; // optional second walker, along with the first
  note: string | null;
  weekly: boolean; // from their weekly walks, not assigned for this date
};

// Assignments by slot; look one up with slotKey. Missing = unassigned.
export type Assignments = Map<string, Assignment>;

// Who can't walk each slot, by slotKey
export type Unavailable = Map<string, string[]>;

export const slotKey = (date: Date, walkTimeId: number) => `${toISODate(date)}|${walkTimeId}`;

// Who walks each slot from `first` to `last` (both included): assignments for
// the date, otherwise weekly walkers who can walk that day
export async function getAssignments(first: Date, last: Date): Promise<Assignments> {
  const rows = (await sql`
    SELECT
      to_char(s.walk_date, 'YYYY-MM-DD') AS date,
      s.walk_time_id,
      s.note,
      s.weekly,
      w.id::text AS user_id,
      w.name,
      w.color,
      w2.id::text AS second_id,
      w2.name AS second_name,
      w2.color AS second_color
    FROM effective_schedule(${toISODate(first)}::date, ${toISODate(last)}::date) AS s
    JOIN walkers AS w ON w.id = s.user_id
    LEFT JOIN walkers AS w2 ON w2.id = s.second_user_id
  `) as {
    date: string;
    walk_time_id: number;
    note: string | null;
    weekly: boolean;
    user_id: string;
    name: string;
    color: string | null;
    second_id: string | null;
    second_name: string | null;
    second_color: string | null;
  }[];

  return new Map(
    rows.map((row) => [
      `${row.date}|${row.walk_time_id}`,
      {
        userId: row.user_id,
        name: row.name,
        color: userColorOrFallback(row.color, row.user_id),
        second: row.second_id
          ? { userId: row.second_id, name: row.second_name!, color: userColorOrFallback(row.second_color, row.second_id) }
          : null,
        note: row.note,
        weekly: row.weekly,
      },
    ]),
  );
}

// Who can't walk each slot from `first` to `last`, so the assign dialog can
// mark them
export async function getUnavailable(first: Date, last: Date): Promise<Unavailable> {
  const rows = (await sql`
    SELECT to_char(u.walk_date, 'YYYY-MM-DD') AS date, u.walk_time_id, u.user_id::text AS user_id
    FROM unavailable_dates AS u
    WHERE u.walk_date BETWEEN ${toISODate(first)}::date AND ${toISODate(last)}::date
    UNION
    SELECT to_char(g.day, 'YYYY-MM-DD'), r.walk_time_id, r.user_id::text
    FROM (SELECT generate_series(${toISODate(first)}::date, ${toISODate(last)}::date, interval '1 day')::date AS day) AS g
    JOIN recurring_unavailability AS r ON r.weekday = EXTRACT(ISODOW FROM g.day)
    WHERE NOT EXISTS (SELECT 1 FROM unavailability_exceptions AS e WHERE e.rule_id = r.id AND e.walk_date = g.day)
  `) as { date: string; walk_time_id: number; user_id: string }[];

  const result: Unavailable = new Map();
  for (const row of rows) {
    const key = `${row.date}|${row.walk_time_id}`;
    result.set(key, [...(result.get(key) ?? []), row.user_id]);
  }
  return result;
}

export async function isUnavailable(userId: string, date: Date, walkTimeId: number): Promise<boolean> {
  const [row] = await sql`SELECT is_unavailable(${userId}::uuid, ${toISODate(date)}::date, ${walkTimeId}) AS unavailable`;
  return row.unavailable === true;
}

// Assigns a slot to a walker, an optional second walker and an optional note,
// replacing whatever it had. A null user unassigns it, which also removes the
// second walker and the note, since they belong to an assignment. Returns
// 'unavailable' if either walker can't walk then. The database rejects
// unknown walk times and people (foreign keys), and a second walker without a
// first or the same as the first (a check). The note is sent as a query
// parameter, so its text is stored as-is and can never change the SQL.
export async function setAssignment(
  date: Date,
  walkTimeId: number,
  userId: string | null,
  secondUserId: string | null,
  note: string | null,
): Promise<'ok' | 'unavailable'> {
  const day = toISODate(date);
  const second = userId ? secondUserId : null;
  for (const walker of [userId, second]) {
    if (!walker) continue;
    if (await isUnavailable(walker, date, walkTimeId)) return 'unavailable';
    await ensureProfile(walker);
  }

  const [{ weekly }] = await sql`SELECT recurring_walker(${day}::date, ${walkTimeId})::text AS weekly`;
  if ((userId === weekly && !second && !note) || (userId === null && weekly === null)) {
    // Just the weekly walker, or nobody where there's no weekly walker: no
    // row needed (and later changes to the weekly walks then apply here too)
    await sql`DELETE FROM walk_assignments WHERE walk_date = ${day} AND walk_time_id = ${walkTimeId}`;
  } else {
    // People, or (user_id NULL) nobody instead of the weekly walker
    await sql`
      INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, second_user_id, note)
      VALUES (${day}, ${walkTimeId}, ${userId}::uuid, ${second}::uuid, ${userId ? note : null})
      ON CONFLICT (walk_date, walk_time_id)
        DO UPDATE SET user_id = EXCLUDED.user_id, second_user_id = EXCLUDED.second_user_id, note = EXCLUDED.note
    `;
  }
  return 'ok';
}

// Assigns a slot only if nobody walks it (no assignment and no weekly walker
// who can walk then). The check is part of the insert, so two people taking
// the same walk at once can't both get it.
export async function takeFreeSlot(
  date: Date,
  walkTimeId: number,
  userId: string,
  note: string | null,
): Promise<'ok' | 'taken' | 'unavailable'> {
  if (await isUnavailable(userId, date, walkTimeId)) return 'unavailable';
  await ensureProfile(userId);
  const day = toISODate(date);
  const rows = await sql`
    INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, note)
    SELECT ${day}::date, ${walkTimeId}, ${userId}::uuid, ${note}
    WHERE recurring_walker(${day}::date, ${walkTimeId}) IS NULL
       OR EXISTS (
         SELECT 1 FROM walk_assignments
         WHERE walk_date = ${day}::date AND walk_time_id = ${walkTimeId} AND user_id IS NULL
       )
    ON CONFLICT (walk_date, walk_time_id)
      DO UPDATE SET user_id = EXCLUDED.user_id, note = EXCLUDED.note
      WHERE walk_assignments.user_id IS NULL
    RETURNING 1
  `;
  return rows.length > 0 ? 'ok' : 'taken';
}

// Joins a walk as its second walker, only if it has a first walker (assigned
// or weekly) who isn't you and no second walker yet. Leaves the note alone.
// Like takeFreeSlot, the checks are part of the change itself.
export async function takeSecondSpot(date: Date, walkTimeId: number, userId: string): Promise<'ok' | 'taken' | 'unavailable'> {
  if (await isUnavailable(userId, date, walkTimeId)) return 'unavailable';
  await ensureProfile(userId);
  const day = toISODate(date);

  // An assigned walk
  const updated = await sql`
    UPDATE walk_assignments SET second_user_id = ${userId}::uuid
    WHERE walk_date = ${day}::date AND walk_time_id = ${walkTimeId}
      AND user_id IS NOT NULL AND user_id <> ${userId}::uuid AND second_user_id IS NULL
    RETURNING 1
  `;
  if (updated.length > 0) return 'ok';

  // A weekly walk without a row for this date yet
  const inserted = await sql`
    INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, second_user_id)
    SELECT ${day}::date, ${walkTimeId}, w.id, ${userId}::uuid
    FROM (SELECT recurring_walker(${day}::date, ${walkTimeId}) AS id) AS w
    WHERE w.id IS NOT NULL AND w.id <> ${userId}::uuid
    ON CONFLICT (walk_date, walk_time_id) DO NOTHING
    RETURNING 1
  `;
  return inserted.length > 0 ? 'ok' : 'taken';
}

// Every account has a user_profiles row (the walk_assignments foreign keys
// need one); make sure, in case an account was made outside the sign-up page
export async function ensureProfile(userId: string): Promise<void> {
  await sql`
    INSERT INTO user_profiles (user_id)
    SELECT id FROM neon_auth."user" WHERE id = ${userId}::uuid
    ON CONFLICT (user_id) DO NOTHING
  `;
}
