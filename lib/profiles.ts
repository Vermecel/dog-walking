import { isAvailabilityLevel, type AvailabilityLevel } from './availability-levels';
import { isUniqueViolation, sql } from './db';
import { isRole, type Role } from './roles';
import { userColorOrFallback, type UserColor } from './user-colors';

// What anyone signed in may see about a user. The email address is left out
// on purpose: only the person themselves and dog owners see it (getEmail).
export type Profile = {
  id: string;
  name: string;
  color: UserColor;
  // For an account: when it signed up. For a walker who hasn't signed up yet
  // (pending): when they were added.
  since: Date;
  pending: boolean;
  archived: boolean; // only shown to developers (canRestoreWalkers)
  role: Role;
  wantsSecondWalker: boolean; // needs or would like someone walking with them
};

// A walk someone is assigned to
export type UpcomingWalk = {
  date: string; // "2026-12-18"
  time: string; // "08:00"
  note: string | null;
  weekly: boolean; // from their weekly walks
  partner: string | null; // the other walker, if they walk it with someone
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUserId(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

// Someone's public profile (account or walker), or null if there's no such
// person (or a banned account)
export async function getProfile(userId: string): Promise<Profile | null> {
  if (!isUserId(userId)) return null;
  const rows = (await sql`
    SELECT id::text AS id, name, created_at AS since, color, pending, archived, role, wants_second_walker
    FROM walkers
    WHERE id = ${userId}::uuid
  `) as {
    id: string;
    name: string;
    since: Date;
    color: string | null;
    pending: boolean;
    archived: boolean;
    role: string | null;
    wants_second_walker: boolean;
  }[];

  const row = rows[0];
  if (!row) return null;
  const { wants_second_walker, ...rest } = row;
  return {
    ...rest,
    wantsSecondWalker: wants_second_walker,
    since: new Date(row.since),
    color: userColorOrFallback(row.color, row.id),
    role: isRole(row.role) ? row.role : null,
  };
}

// The user's next walks, from `fromDate` (YYYY-MM-DD) on, soonest first
export async function getUpcomingWalks(userId: string, fromDate: string, limit = 10): Promise<UpcomingWalk[]> {
  // Assigned walks (as first or second walker) plus weekly ones, a year ahead
  const rows = await sql`
    SELECT to_char(s.walk_date, 'YYYY-MM-DD') AS date, to_char(t.walk_time, 'HH24:MI') AS time, s.note, s.weekly,
      CASE WHEN s.user_id = ${userId}::uuid THEN w2.name ELSE w1.name END AS partner
    FROM effective_schedule(${fromDate}::date, ${fromDate}::date + 365) AS s
    JOIN walk_times AS t ON t.id = s.walk_time_id
    LEFT JOIN walkers AS w1 ON w1.id = s.user_id
    LEFT JOIN walkers AS w2 ON w2.id = s.second_user_id
    WHERE s.user_id = ${userId}::uuid OR s.second_user_id = ${userId}::uuid
    ORDER BY s.walk_date, t.walk_time
    LIMIT ${limit}
  `;
  return rows as UpcomingWalk[];
}

// Who has each colour, so the colour picker can show who took what. An
// archived walker's colour is free to take (setUserColor, updateWalker).
export async function getColorOwners(): Promise<Partial<Record<UserColor, { id: string; name: string }>>> {
  const rows = (await sql`
    SELECT color, id::text AS id, name
    FROM walkers
    WHERE color IS NOT NULL AND NOT archived
  `) as { color: UserColor; id: string; name: string }[];
  return Object.fromEntries(rows.map(({ color, id, name }) => [color, { id, name }]));
}

// Gives the user a new colour. Returns false if someone else already has it
// (user_profiles.color is UNIQUE, so two people can never end up sharing one).
export async function setUserColor(userId: string, color: UserColor): Promise<boolean> {
  try {
    await sql.transaction([
      sql`UPDATE user_profiles SET color = NULL WHERE color = ${color} AND archived_at IS NOT NULL`,
      sql`
        INSERT INTO user_profiles (user_id, color) VALUES (${userId}, ${color})
        ON CONFLICT (user_id) DO UPDATE SET color = EXCLUDED.color
      `,
    ]);
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

// An account's email address, or null for a walker who hasn't signed up.
// Private: only call this for someone who may see it (canSeeEmails in
// lib/roles.ts), going by their actual role.
export async function getEmail(userId: string): Promise<string | null> {
  const rows = (await sql`SELECT email FROM neon_auth."user" WHERE id = ${userId}::uuid`) as { email: string }[];
  return rows[0]?.email ?? null;
}

// The phone number (stored form, see lib/phone.ts), or null if there's none
// yet. Private: only call this for the signed-in user themselves, or for a
// walker who hasn't signed up (whom everyone signed in may manage).
export async function getPhone(userId: string): Promise<string | null> {
  const rows = (await sql`SELECT phone FROM user_profiles WHERE user_id = ${userId}`) as { phone: string }[];
  return rows[0]?.phone ?? null;
}

// Stores the user's phone number; `phone` must already be cleaned by
// cleanPhone. Returns false if someone else (an account or a walker) has it:
// phone numbers are unique, because sign-up matches walkers by them.
export async function setPhone(userId: string, phone: string): Promise<boolean> {
  try {
    await sql`
      INSERT INTO user_profiles (user_id, phone) VALUES (${userId}, ${phone})
      ON CONFLICT (user_id) DO UPDATE SET phone = EXCLUDED.phone
    `;
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

// Someone's role (null: a walker, the default). See lib/roles.ts. For what
// the signed-in user may do, use getMyRole (lib/auth/my-role.ts) instead.
export async function getRole(userId: string): Promise<Role> {
  const rows = (await sql`SELECT role FROM user_profiles WHERE user_id = ${userId}::uuid`) as { role: string | null }[];
  const role = rows[0]?.role ?? null;
  return isRole(role) ? role : null;
}

// Sets someone's role (an account or a walker who hasn't signed up). Returns
// false if there's no such person. An account without a user_profiles row
// gets one.
export async function setRole(userId: string, role: Role): Promise<boolean> {
  const rows = await sql`
    INSERT INTO user_profiles (user_id, role)
    SELECT id, ${role} FROM walkers WHERE id = ${userId}::uuid AND NOT archived
    ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role
    RETURNING 1
  `;
  return rows.length > 0;
}

// How available someone is (lib/availability-levels.ts); null if not set.
// Only for admins: never fetch it for anyone else's page.
export async function getAvailabilityLevel(userId: string): Promise<AvailabilityLevel | null> {
  const rows = (await sql`SELECT availability_level FROM user_profiles WHERE user_id = ${userId}::uuid`) as {
    availability_level: number | null;
  }[];
  const level = rows[0]?.availability_level ?? null;
  return isAvailabilityLevel(level) ? level : null;
}

// Sets how available someone is. Returns false if there's no such person. An
// account without a user_profiles row gets one.
export async function setAvailabilityLevel(userId: string, level: AvailabilityLevel): Promise<boolean> {
  const rows = await sql`
    INSERT INTO user_profiles (user_id, availability_level)
    SELECT id, ${level} FROM walkers WHERE id = ${userId}::uuid AND NOT archived
    ON CONFLICT (user_id) DO UPDATE SET availability_level = EXCLUDED.availability_level
    RETURNING 1
  `;
  return rows.length > 0;
}

// Sets whether someone needs or would like a second walker. Returns false if
// there's no such person. An account without a user_profiles row gets one.
export async function setWantsSecondWalker(userId: string, wants: boolean): Promise<boolean> {
  const rows = await sql`
    INSERT INTO user_profiles (user_id, wants_second_walker)
    SELECT id, ${wants} FROM walkers WHERE id = ${userId}::uuid AND NOT archived
    ON CONFLICT (user_id) DO UPDATE SET wants_second_walker = EXCLUDED.wants_second_walker
    RETURNING 1
  `;
  return rows.length > 0;
}

// Every account has a user_profiles row (foreign keys elsewhere need one);
// makes sure, in case an account was made outside the sign-up page. Does
// nothing for walkers who haven't signed up (they always have one).
export async function ensureProfile(userId: string): Promise<void> {
  await sql`
    INSERT INTO user_profiles (user_id)
    SELECT id FROM neon_auth."user" WHERE id = ${userId}::uuid
    ON CONFLICT (user_id) DO NOTHING
  `;
}
