import { sql } from './db';
import { userColorOrFallback, type UserColor } from './user-colors';

// Someone who can walk the dogs, as shown in the schedule: an account, or a
// walker who hasn't signed up yet (`pending`; see lib/walkers.ts)
export type ScheduleUser = {
  id: string;
  name: string;
  color: UserColor;
  pending: boolean;
  archived: boolean; // can't be picked; only shown on walks they walked
};

// Everyone (banned accounts excluded), archived walkers included: walkers
// before dog owners (owners last, whatever their availability), each group
// with the most available first (lib/availability-levels.ts; not set yet
// counts as 2), then by name. The assign dialog also moves whoever can't (or
// usually can't) walk a given slot to the bottom (user-combobox.tsx).
export async function getScheduleUsers(): Promise<ScheduleUser[]> {
  const rows = (await sql`
    SELECT id::text AS id, name, color, pending, archived
    FROM walkers
    ORDER BY role IS NOT DISTINCT FROM 'owner', coalesce(availability_level, 2) DESC, lower(name), id
  `) as { id: string; name: string; color: string | null; pending: boolean; archived: boolean }[];

  return rows.map((row) => ({ ...row, color: userColorOrFallback(row.color, row.id) }));
}
