import { toISODate } from './calendar';
import { sql } from './db';
import { userColorOrFallback, type UserColor } from './user-colors';

// Who walks a given slot (see db/walk_assignments.sql)
export type Assignment = {
  userId: string;
  name: string;
  color: UserColor;
  note: string | null;
};

// Assignments by slot; look one up with slotKey. Missing = unassigned.
export type Assignments = Map<string, Assignment>;

export const slotKey = (date: Date, walkTimeId: number) => `${toISODate(date)}|${walkTimeId}`;

// All assignments from `first` to `last` (both included)
export async function getAssignments(first: Date, last: Date): Promise<Assignments> {
  const rows = (await sql`
    SELECT
      to_char(a.walk_date, 'YYYY-MM-DD') AS date,
      a.walk_time_id,
      a.note,
      w.id::text AS user_id,
      w.name,
      w.color
    FROM walk_assignments AS a
    JOIN walkers AS w ON w.id = a.user_id
    WHERE a.walk_date BETWEEN ${toISODate(first)} AND ${toISODate(last)}
  `) as { date: string; walk_time_id: number; note: string | null; user_id: string; name: string; color: string | null }[];

  return new Map(
    rows.map((row) => [
      `${row.date}|${row.walk_time_id}`,
      {
        userId: row.user_id,
        name: row.name,
        color: userColorOrFallback(row.color, row.user_id),
        note: row.note,
      },
    ]),
  );
}

// Assigns a slot to a user with an optional note, replacing whoever (and
// whatever note) it had. A null user unassigns it, which also removes its note,
// since a note belongs to an assignment. The database rejects unknown walk
// times and people (foreign keys). The note is sent as a query parameter, so
// its text is stored as-is and can never change the SQL.
export async function setAssignment(
  date: Date,
  walkTimeId: number,
  userId: string | null,
  note: string | null,
): Promise<void> {
  if (userId) {
    await ensureProfile(userId);
    await sql`
      INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, note)
      VALUES (${toISODate(date)}, ${walkTimeId}, ${userId}::uuid, ${note})
      ON CONFLICT (walk_date, walk_time_id)
        DO UPDATE SET user_id = EXCLUDED.user_id, note = EXCLUDED.note
    `;
  } else {
    await sql`
      DELETE FROM walk_assignments
      WHERE walk_date = ${toISODate(date)} AND walk_time_id = ${walkTimeId}
    `;
  }
}


// Assigns a slot only if nobody has it yet; false if someone does. The check
// is part of the insert, so two people taking the same walk at once can't
// both get it.
export async function takeFreeSlot(date: Date, walkTimeId: number, userId: string, note: string | null): Promise<boolean> {
  await ensureProfile(userId);
  const rows = await sql`
    INSERT INTO walk_assignments (walk_date, walk_time_id, user_id, note)
    VALUES (${toISODate(date)}, ${walkTimeId}, ${userId}::uuid, ${note})
    ON CONFLICT (walk_date, walk_time_id) DO NOTHING
    RETURNING 1
  `;
  return rows.length > 0;
}

// Every account has a user_profiles row (the walk_assignments foreign key
// needs one); make sure, in case an account was made outside the sign-up page
async function ensureProfile(userId: string): Promise<void> {
  await sql`
    INSERT INTO user_profiles (user_id)
    SELECT id FROM neon_auth."user" WHERE id = ${userId}::uuid
    ON CONFLICT (user_id) DO NOTHING
  `;
}
