import { sql } from './db';
import { userColorOrFallback, type UserColor } from './user-colors';

// What anyone signed in may see about a user. The email address is left out
// on purpose: only its owner sees it, and that comes from their own session.
export type Profile = {
  id: string;
  name: string;
  color: UserColor;
  memberSince: Date;
};

// A walk someone is assigned to
export type UpcomingWalk = {
  date: string; // "2026-12-18"
  time: string; // "08:00"
  note: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUserId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

// A user's public profile, or null if there's no such (or a banned) user
export async function getProfile(userId: string): Promise<Profile | null> {
  if (!isUserId(userId)) return null;
  const rows = (await sql`
    SELECT u.id::text AS id, u.name, u."createdAt" AS "memberSince", c.color
    FROM neon_auth."user" AS u
    LEFT JOIN user_profiles AS c ON c.user_id = u.id
    WHERE u.id = ${userId} AND u.banned IS NOT TRUE
  `) as { id: string; name: string; memberSince: Date; color: string | null }[];

  const row = rows[0];
  if (!row) return null;
  return { ...row, memberSince: new Date(row.memberSince), color: userColorOrFallback(row.color, row.id) };
}

// The user's next walks, from `fromDate` (YYYY-MM-DD) on, soonest first
export async function getUpcomingWalks(userId: string, fromDate: string, limit = 10): Promise<UpcomingWalk[]> {
  const rows = await sql`
    SELECT to_char(a.walk_date, 'YYYY-MM-DD') AS date, to_char(t.walk_time, 'HH24:MI') AS time, a.note
    FROM walk_assignments AS a
    JOIN walk_times AS t ON t.id = a.walk_time_id
    WHERE a.user_id = ${userId} AND a.walk_date >= ${fromDate}::date
    ORDER BY a.walk_date, t.walk_time
    LIMIT ${limit}
  `;
  return rows as UpcomingWalk[];
}

// Which user has each colour, so the colour picker can show who took what
export async function getColorOwners(): Promise<Partial<Record<UserColor, { id: string; name: string }>>> {
  const rows = (await sql`
    SELECT c.color, u.id::text AS id, u.name
    FROM user_profiles AS c
    JOIN neon_auth."user" AS u ON u.id = c.user_id
    WHERE c.color IS NOT NULL
  `) as { color: UserColor; id: string; name: string }[];
  return Object.fromEntries(rows.map(({ color, id, name }) => [color, { id, name }]));
}

// Gives the user a new colour. Returns false if someone else already has it
// (user_profiles.color is UNIQUE, so two people can never end up sharing one).
export async function setUserColor(userId: string, color: UserColor): Promise<boolean> {
  try {
    await sql`
      INSERT INTO user_profiles (user_id, color) VALUES (${userId}, ${color})
      ON CONFLICT (user_id) DO UPDATE SET color = EXCLUDED.color
    `;
    return true;
  } catch (error) {
    if ((error as { code?: string }).code === '23505') return false; // unique_violation
    throw error;
  }
}

// The user's phone number (stored form, see lib/phone.ts), or null if they
// have none yet. Private: only call this for the signed-in user themselves.
export async function getPhone(userId: string): Promise<string | null> {
  const rows = (await sql`SELECT phone FROM user_profiles WHERE user_id = ${userId}`) as { phone: string }[];
  return rows[0]?.phone ?? null;
}

// Stores the user's phone number; `phone` must already be cleaned by cleanPhone
export async function setPhone(userId: string, phone: string): Promise<void> {
  await sql`
    INSERT INTO user_profiles (user_id, phone) VALUES (${userId}, ${phone})
    ON CONFLICT (user_id) DO UPDATE SET phone = EXCLUDED.phone
  `;
}
