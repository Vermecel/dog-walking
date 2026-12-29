import { sql } from './db';
import { handOutOrder } from './user-color-palette';

export { isUserColor, userColorOrFallback, userColors, type UserColor } from './user-color-palette';

// Gives everyone without a colour (accounts and walkers who haven't signed
// up) the first colour nobody has yet (in handOutOrder), oldest first. Users
// beyond the palette's size get none until a colour frees up.
export async function assignMissingUserColors(): Promise<void> {
  await sql`
    WITH free AS (
      SELECT color, row_number() OVER (ORDER BY position) AS n
      FROM unnest(${handOutOrder as string[]}::text[]) WITH ORDINALITY AS palette (color, position)
      WHERE color NOT IN (SELECT color FROM user_profiles WHERE color IS NOT NULL)
    ),
    uncoloured AS (
      SELECT id, row_number() OVER (ORDER BY created_at, id) AS n
      FROM walkers
      WHERE color IS NULL AND NOT archived
    )
    INSERT INTO user_profiles (user_id, color)
    SELECT uncoloured.id, free.color
    FROM uncoloured JOIN free USING (n)
    ON CONFLICT (user_id) DO UPDATE SET color = EXCLUDED.color
    WHERE user_profiles.color IS NULL
  `;
}
