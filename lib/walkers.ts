import { sql } from './db';
import { assignMissingUserColors } from './user-colors';
import type { UserColor } from './user-color-palette';

// Walkers who haven't signed up yet: rows in user_profiles with a name and a
// phone number but no Neon Auth account (see db/user_profiles.sql). They can
// be assigned walks like anyone else. When someone signs up with their phone
// number, claimWalker hands everything over to the new account.
//
// Callers must pass cleaned values (cleanName, cleanPhone) and check the
// user is signed in.

const UNIQUE_VIOLATION = '23505';
const isUniqueViolation = (error: unknown, constraint: string) =>
  (error as { code?: string; constraint?: string }).code === UNIQUE_VIOLATION &&
  (error as { constraint?: string }).constraint === constraint;

export type WalkerResult = 'ok' | 'phone_taken' | 'color_taken' | 'walker_not_found';

// Adds a walker and gives them the next free colour. Returns their id.
export async function createWalker(name: string, phone: string): Promise<{ id: string } | 'phone_taken'> {
  try {
    const rows = (await sql`
      INSERT INTO user_profiles (name, phone) VALUES (${name}, ${phone})
      RETURNING user_id::text AS id
    `) as { id: string }[];
    await assignMissingUserColors();
    return rows[0];
  } catch (error) {
    if (isUniqueViolation(error, 'user_profiles_phone_key')) return 'phone_taken';
    throw error;
  }
}

// Changes a walker's name, phone number and colour, all at once
export async function updateWalker(
  id: string,
  { name, phone, color }: { name: string; phone: string; color: UserColor },
): Promise<WalkerResult> {
  try {
    const rows = await sql`
      UPDATE user_profiles SET name = ${name}, phone = ${phone}, color = ${color}
      WHERE user_id = ${id}::uuid AND name IS NOT NULL
      RETURNING 1
    `;
    return rows.length > 0 ? 'ok' : 'walker_not_found';
  } catch (error) {
    if (isUniqueViolation(error, 'user_profiles_phone_key')) return 'phone_taken';
    if (isUniqueViolation(error, 'user_profiles_color_key')) return 'color_taken';
    throw error;
  }
}

// Removes a walker who hasn't signed up, and with them their walks (the
// walk_assignments foreign key cascades). Accounts can't be removed this way.
export async function removeWalker(id: string): Promise<boolean> {
  const [, rows] = await sql.transaction([
    // Where they had a second walker, that person keeps the walk (deleting
    // the walker would otherwise delete the whole assignment)
    sql`
      UPDATE walk_assignments SET user_id = second_user_id, second_user_id = NULL
      WHERE user_id = ${id}::uuid AND second_user_id IS NOT NULL
        AND EXISTS (SELECT 1 FROM user_profiles WHERE user_id = ${id}::uuid AND name IS NOT NULL)
    `,
    sql`DELETE FROM user_profiles WHERE user_id = ${id}::uuid AND name IS NOT NULL RETURNING 1`,
  ]);
  return rows.length > 0;
}

// Whether a walker who hasn't signed up has this phone number (sign-up
// requires one)
export async function hasWalkerWithPhone(phone: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM user_profiles WHERE phone = ${phone} AND name IS NOT NULL`;
  return rows.length > 0;
}

// Hands the walker with this phone number over to a new account: their row
// gets the account's id, which moves their colour and phone number with it,
// and the walk_assignments foreign key (ON UPDATE CASCADE) moves their walks.
// Their name is cleared, since the account's own name (from the sign-up form)
// takes over. One statement, so it happens completely or not at all; the
// walker's old id is gone afterwards.
//
// Returns false if there was no such walker any more (say, someone else
// signed up with the number a moment earlier); the account then gets a
// profile of its own instead.
export async function claimWalker(phone: string, userId: string): Promise<boolean> {
  const rows = await sql`
    UPDATE user_profiles SET user_id = ${userId}::uuid, name = NULL
    WHERE phone = ${phone} AND name IS NOT NULL
    RETURNING 1
  `;
  if (rows.length > 0) return true;

  await sql`INSERT INTO user_profiles (user_id) VALUES (${userId}::uuid) ON CONFLICT (user_id) DO NOTHING`;
  await assignMissingUserColors();
  return false;
}
