import { sql } from './db';
import { userColorOrFallback, type UserColor } from './user-colors';

// A Neon Auth account, as shown in the schedule
export type ScheduleUser = {
  id: string;
  name: string;
  color: UserColor;
};

// Everyone who can be assigned a walk (banned accounts excluded), by name
export async function getScheduleUsers(): Promise<ScheduleUser[]> {
  const rows = (await sql`
    SELECT u.id::text AS id, u.name, c.color
    FROM neon_auth."user" AS u
    LEFT JOIN user_profiles AS c ON c.user_id = u.id
    WHERE u.banned IS NOT TRUE
    ORDER BY lower(u.name), u.id
  `) as { id: string; name: string; color: string | null }[];

  return rows.map((row) => ({ ...row, color: userColorOrFallback(row.color, row.id) }));
}
