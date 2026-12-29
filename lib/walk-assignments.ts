import type { NeonQueryPromise } from '@neondatabase/serverless';
import { toISODate } from './calendar';
import { sql, transactionAs } from './db';
import { ensureProfile } from './profiles';
import { userColorOrFallback, type UserColor } from './user-colors';

export type Walker = { userId: string; name: string; color: UserColor };

// Who walks a given slot (see db/walk_assignments.sql and db/availability.sql)
export type Assignment = Walker & {
  second: Walker | null; // optional second walker, along with the first
  note: string | null;
  weekly: boolean; // from their weekly walks, not assigned for this date
  wantsSecond: boolean; // the (first) walker needs or would like a second walker
};

// Assignments by slot; look one up with slotKey. Missing = unassigned.
export type Assignments = Map<string, Assignment>;

// Who can't walk each slot, by slotKey: dates = an unavailable date (can't be
// assigned); weekly = weekly unavailability (usually can't, but can still be
// assigned, e.g. when they can after all)
export type SlotUnavailability = { dates: string[]; weekly: string[] };
export type Unavailable = Map<string, SlotUnavailability>;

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
      w.wants_second_walker,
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
    wants_second_walker: boolean;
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
        wantsSecond: row.wants_second_walker,
      },
    ]),
  );
}

// Who can't walk each slot from `first` to `last`, so the assign dialog can
// mark them
export async function getUnavailable(first: Date, last: Date): Promise<Unavailable> {
  const rows = (await sql`
    SELECT to_char(u.walk_date, 'YYYY-MM-DD') AS date, u.walk_time_id, u.user_id::text AS user_id, 'dates' AS kind
    FROM unavailable_dates AS u
    WHERE u.walk_date BETWEEN ${toISODate(first)}::date AND ${toISODate(last)}::date
    UNION
    SELECT to_char(g.day, 'YYYY-MM-DD'), r.walk_time_id, r.user_id::text, 'weekly'
    FROM (SELECT generate_series(${toISODate(first)}::date, ${toISODate(last)}::date, interval '1 day')::date AS day) AS g
    JOIN recurring_unavailability AS r ON r.weekday = EXTRACT(ISODOW FROM g.day)
  `) as { date: string; walk_time_id: number; user_id: string; kind: 'dates' | 'weekly' }[];

  const result: Unavailable = new Map();
  for (const row of rows) {
    const key = `${row.date}|${row.walk_time_id}`;
    const slot = result.get(key) ?? { dates: [], weekly: [] };
    slot[row.kind].push(row.user_id);
    result.set(key, slot);
  }
  return result;
}

// Whether someone has said they can't walk on this date at this time. (Weekly
// unavailability doesn't count here: assigning them overrides it.)
export async function hasUnavailableDate(userId: string, date: Date, walkTimeId: number): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM unavailable_dates
    WHERE user_id = ${userId}::uuid AND walk_date = ${toISODate(date)}::date AND walk_time_id = ${walkTimeId}
  `;
  return rows.length > 0;
}

// Assigns a slot to a walker, an optional second walker and an optional note,
// replacing whatever it had. A null user unassigns it, which also removes the
// second walker and the note, since they belong to an assignment. Returns
// 'unavailable' if either walker can't walk on that date (weekly
// unavailability doesn't stop it), or is archived and wasn't on this walk. The database rejects
// unknown walk times and people (foreign keys), and a second walker without a
// first or the same as the first (a check). The note is sent as a query
// parameter, so its text is stored as-is and can never change the SQL.
// actorId is the signed-in user, for the change log.
export async function setAssignment(
  actorId: string,
  date: Date,
  walkTimeId: number,
  userId: string | null,
  secondUserId: string | null,
  note: string | null,
): Promise<'ok' | 'unavailable'> {
  const day = toISODate(date);
  const second = userId ? secondUserId : null;
  const archived = await sql`
    SELECT 1 FROM user_profiles AS p
    WHERE p.user_id = ANY(${[userId, second].filter((id) => id !== null)}::uuid[]) AND p.archived_at IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM walk_assignments AS a
        WHERE a.walk_date = ${day}::date AND a.walk_time_id = ${walkTimeId} AND p.user_id IN (a.user_id, a.second_user_id)
      )
  `;
  if (archived.length > 0) return 'unavailable';
  for (const walker of [userId, second]) {
    if (!walker) continue;
    if (await hasUnavailableDate(walker, date, walkTimeId)) return 'unavailable';
    await ensureProfile(walker);
  }

  const [{ weekly, weeklySecond }] = await sql`
    SELECT recurring_walker(${day}::date, ${walkTimeId})::text AS weekly,
      recurring_second_walker(${day}::date, ${walkTimeId})::text AS "weeklySecond"
  `;
  if ((userId === weekly && second === weeklySecond && !note) || (userId === null && weekly === null)) {
    // Just the weekly walkers, or nobody where there are no weekly walkers: no
    // row needed (and later changes to the weekly walks then apply here too)
    await transactionAs(actorId, [
      sql`DELETE FROM walk_assignments WHERE walk_date = ${day} AND walk_time_id = ${walkTimeId}`,
    ]);
  } else {
    // People, or (user_id NULL) nobody instead of the weekly walker
    await transactionAs(actorId, [
      sql`
        INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, second_user_id, note)
        VALUES (${day}, ${walkTimeId}, ${userId}::uuid, ${second}::uuid, ${userId ? note : null})
        ON CONFLICT (walk_date, walk_time_id)
          DO UPDATE SET user_id = EXCLUDED.user_id, second_user_id = EXCLUDED.second_user_id, note = EXCLUDED.note
      `,
    ]);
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
  if (await hasUnavailableDate(userId, date, walkTimeId)) return 'unavailable';
  await ensureProfile(userId);
  const day = toISODate(date);
  const [rows] = await transactionAs(userId, [
    sql`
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
    `,
  ]);
  return rows.length > 0 ? 'ok' : 'taken';
}

// Joins a walk as its second walker, only if it has a first walker (assigned
// or weekly) who isn't you and no second walker yet. Leaves the note alone.
// Like takeFreeSlot, the checks are part of the change itself.
export async function takeSecondSpot(date: Date, walkTimeId: number, userId: string): Promise<'ok' | 'taken' | 'unavailable'> {
  if (await hasUnavailableDate(userId, date, walkTimeId)) return 'unavailable';
  await ensureProfile(userId);
  const day = toISODate(date);

  // An assigned walk
  const [updated] = await transactionAs(userId, [
    sql`
      UPDATE walk_assignments SET second_user_id = ${userId}::uuid
      WHERE walk_date = ${day}::date AND walk_time_id = ${walkTimeId}
        AND user_id IS NOT NULL AND user_id <> ${userId}::uuid AND second_user_id IS NULL
      RETURNING 1
    `,
  ]);
  if (updated.length > 0) return 'ok';

  // A weekly walk without a row for this date yet, and with one weekly
  // walker that day (two leaves no room)
  const [inserted] = await transactionAs(userId, [
    sql`
      INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, second_user_id)
      SELECT ${day}::date, ${walkTimeId}, w.walkers[1], ${userId}::uuid
      FROM (SELECT recurring_walkers(${day}::date, ${walkTimeId}) AS walkers) AS w
      WHERE cardinality(w.walkers) = 1 AND w.walkers[1] <> ${userId}::uuid
      ON CONFLICT (walk_date, walk_time_id) DO NOTHING
      RETURNING 1
    `,
  ]);
  return inserted.length > 0 ? 'ok' : 'taken';
}

// Writes down someone's weekly walks up to now as walks on their dates. The
// schedule works weekly walks out from recurring_walks, also in the past, so
// run this first in any transaction that ends a weekly walk; what they already
// walked then stays. `who` is SQL for their id; `now` is localNow(). `slot`
// limits it to some weekly walks. Adds nothing to the change log, since the
// same people walk.
export const keepPastWeeklyWalks = (
  who: NeonQueryPromise<false, false>,
  now: string,
  slot: { weekday: number; walkTimeIds: number[] } | null = null,
) => sql`
  INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, second_user_id)
  SELECT s.walk_date, s.walk_time_id, s.user_id, s.second_user_id
  FROM recurring_walks AS r
  JOIN walk_times AS t ON t.id = r.walk_time_id
  CROSS JOIN LATERAL effective_schedule((r.created_at AT TIME ZONE 'Europe/Amsterdam')::date, ${now}::timestamp::date) AS s
  WHERE r.user_id = ${who} AND s.weekly
    AND (${slot?.weekday ?? null}::int IS NULL OR r.weekday = ${slot?.weekday ?? null}::int)
    AND (${slot?.walkTimeIds ?? null}::int[] IS NULL OR r.walk_time_id = ANY(${slot?.walkTimeIds ?? null}::int[]))
    AND s.walk_time_id = r.walk_time_id AND EXTRACT(ISODOW FROM s.walk_date) = r.weekday
    AND (s.user_id = r.user_id OR s.second_user_id = r.user_id)
    AND s.walk_date + t.walk_time <= ${now}::timestamp
  ON CONFLICT DO NOTHING
`;
