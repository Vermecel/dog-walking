import { sql } from './db';

// The change log: who was put on or taken off a walk. Database triggers write
// it (db/walk_log.sql); the app only reads it and deletes entries.

export type WalkLogEntry = {
  id: string;
  changedAt: Date;
  assigned: boolean; // put on the walk, or taken off
  person: string | null;
  actor: string | null; // null: changed outside the app
  date: string | null; // "2026-12-25", or null for a weekly walk:
  weekday: number | null; // 1 = Monday ... 7 = Sunday
  time: string; // "09:00"
  reason: 'unavailable' | 'available_again' | 'walker_archived' | 'walker_removed' | 'walk_time_removed' | null;
};

export const isLogId = (value: unknown): value is string => typeof value === 'string' && /^\d{1,18}$/.test(value);

const PAGE_SIZE = 50;

// The newest entries, or those before a given one, and whether there are more.
// People have their current name, or the one they had when they were removed.
export async function getWalkLog(before: string | null): Promise<{ entries: WalkLogEntry[]; hasOlder: boolean }> {
  const rows = (await sql`
    SELECT id::text, changed_at AS "changedAt", assigned, weekday, reason,
      COALESCE(person_name(person_id), person_name) AS person,
      COALESCE(person_name(actor_id), actor_name) AS actor,
      to_char(walk_date, 'YYYY-MM-DD') AS date,
      to_char(walk_time, 'HH24:MI') AS time
    FROM walk_log
    WHERE ${before}::bigint IS NULL OR walk_log.id < ${before}::bigint
    ORDER BY walk_log.id DESC
    LIMIT ${PAGE_SIZE + 1}
  `) as WalkLogEntry[];
  return { entries: rows.slice(0, PAGE_SIZE), hasOlder: rows.length > PAGE_SIZE };
}

export async function deleteLogEntries(ids: string[]): Promise<void> {
  await sql`DELETE FROM walk_log WHERE id = ANY(${ids}::bigint[])`;
}
