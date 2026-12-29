import { localNow } from './calendar';
import { isUniqueViolation, sql, transactionAs } from './db';
import { ensureProfile } from './profiles';
import { assignMissingUserColors } from './user-colors';
import type { UserColor } from './user-color-palette';
import { keepPastWeeklyWalks } from './walk-assignments';

// Walkers who haven't signed up yet: rows in user_profiles with a name and a
// phone number but no Neon Auth account (see db/user_profiles.sql). They can
// be assigned walks like anyone else. When someone signs up with their phone
// number, claimWalker hands everything over to the new account.
//
// Callers must pass cleaned values (cleanName, cleanPhone) and check the
// user is signed in.

// phone_archived: an archived walker has the number
export type WalkerResult = 'ok' | 'phone_taken' | 'phone_archived' | 'color_taken' | 'walker_not_found';

// Why a phone number is refused: a walker's, or an archived one's (whom the
// person adding them can't see)
async function phoneRefusal(phone: string): Promise<'phone_taken' | 'phone_archived'> {
  const rows = await sql`SELECT 1 FROM user_profiles WHERE phone = ${phone} AND archived_at IS NOT NULL`;
  return rows.length > 0 ? 'phone_archived' : 'phone_taken';
}

// Adds a walker and gives them the next free colour. Returns their id.
export async function createWalker(name: string, phone: string): Promise<{ id: string } | 'phone_taken' | 'phone_archived'> {
  try {
    const rows = (await sql`
      INSERT INTO user_profiles (name, phone) VALUES (${name}, ${phone})
      RETURNING user_id::text AS id
    `) as { id: string }[];
    await assignMissingUserColors();
    return rows[0];
  } catch (error) {
    if (isUniqueViolation(error, 'user_profiles_phone_key')) return phoneRefusal(phone);
    throw error;
  }
}

// Changes a walker's name, phone number and colour, all at once. An archived
// walker gives up a colour someone else picks.
export async function updateWalker(
  id: string,
  { name, phone, color }: { name: string; phone: string; color: UserColor },
): Promise<WalkerResult> {
  try {
    const [, rows] = await sql.transaction([
      sql`UPDATE user_profiles SET color = NULL WHERE color = ${color} AND archived_at IS NOT NULL`,
      sql`
        UPDATE user_profiles SET name = ${name}, phone = ${phone}, color = ${color}
        WHERE user_id = ${id}::uuid AND name IS NOT NULL AND archived_at IS NULL
        RETURNING 1
      `,
    ]);
    return rows.length > 0 ? 'ok' : 'walker_not_found';
  } catch (error) {
    if (isUniqueViolation(error, 'user_profiles_phone_key')) return phoneRefusal(phone);
    if (isUniqueViolation(error, 'user_profiles_color_key')) return 'color_taken';
    throw error;
  }
}

// Archives a walker who hasn't signed up: they're no longer listed and can't
// be assigned walks or sign up. Walks up to now stay as they were; they're
// taken off later ones and off their weekly walks (a second walker takes such
// a walk over). Accounts can't be archived. actorId is the signed-in user,
// for the change log.
export async function archiveWalker(actorId: string, id: string): Promise<boolean> {
  const now = localNow();
  // The steps after the first find the walker through this, so that they do
  // nothing for an account
  const archivedId = sql`(SELECT user_id FROM user_profiles WHERE user_id = ${id}::uuid AND archived_at IS NOT NULL)`;
  const [archived] = await transactionAs(
    actorId,
    [
      sql`
        UPDATE user_profiles SET archived_at = now()
        WHERE user_id = ${id}::uuid AND name IS NOT NULL AND archived_at IS NULL
        RETURNING 1
      `,
      keepPastWeeklyWalks(archivedId, now),
      sql`DELETE FROM recurring_walks WHERE user_id = ${archivedId}`,
      // Second weekly walkers left on their own become the first
      sql`
        UPDATE recurring_walks AS r SET position = 1
        WHERE r.position = 2 AND NOT EXISTS (
          SELECT 1 FROM recurring_walks AS f WHERE f.weekday = r.weekday AND f.walk_time_id = r.walk_time_id AND f.position = 1
        )
      `,
      sql`
        UPDATE walk_assignments AS a SET user_id = a.second_user_id, second_user_id = NULL
        FROM walk_times AS t
        WHERE t.id = a.walk_time_id AND a.walk_date + t.walk_time > ${now}::timestamp
          AND a.user_id = ${archivedId} AND a.second_user_id IS NOT NULL
      `,
      sql`
        UPDATE walk_assignments AS a SET second_user_id = NULL
        FROM walk_times AS t
        WHERE t.id = a.walk_time_id AND a.walk_date + t.walk_time > ${now}::timestamp AND a.second_user_id = ${archivedId}
      `,
      sql`
        DELETE FROM walk_assignments AS a USING walk_times AS t
        WHERE t.id = a.walk_time_id AND a.walk_date + t.walk_time > ${now}::timestamp AND a.user_id = ${archivedId}
      `,
    ],
    'walker_archived',
  );
  return archived.length > 0;
}

// Brings an archived walker back. Their earlier upcoming and weekly walks
// don't come back; others may have taken those over.
export async function restoreWalker(id: string): Promise<boolean> {
  const rows = await sql`
    UPDATE user_profiles SET archived_at = NULL
    WHERE user_id = ${id}::uuid AND archived_at IS NOT NULL
    RETURNING 1
  `;
  await assignMissingUserColors(); // someone may have taken theirs
  return rows.length > 0;
}

// Whether a walker who hasn't signed up has this phone number (sign-up
// requires one). Archived walkers don't count.
export async function hasWalkerWithPhone(phone: string): Promise<boolean> {
  const rows = await sql`SELECT 1 FROM user_profiles WHERE phone = ${phone} AND name IS NOT NULL AND archived_at IS NULL`;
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
    WHERE phone = ${phone} AND name IS NOT NULL AND archived_at IS NULL
    RETURNING 1
  `;
  if (rows.length > 0) return true;

  await ensureProfile(userId);
  await assignMissingUserColors();
  return false;
}
