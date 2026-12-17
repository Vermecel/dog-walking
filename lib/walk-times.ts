import { sql } from './db';

// One row of the walk_times table (see db/walk_times.sql)
export type WalkTime = {
  id: number;
  time: string; // "07:30:00"
};

// All walk times, earliest first. The same list applies to every day.
export async function getWalkTimes(): Promise<WalkTime[]> {
  const rows = await sql`
    SELECT id, to_char(walk_time, 'HH24:MI') AS time
    FROM walk_times
    ORDER BY walk_time
  `;
  return rows as WalkTime[];
}
