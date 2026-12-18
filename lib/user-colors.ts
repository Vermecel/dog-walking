import { sql } from './db';
import { handOutOrder } from './user-color-palette';

export { isUserColor, userColorOrFallback, userColors, type UserColor } from './user-color-palette';

// Gives every user without a colour the first colour nobody has yet (in
// handOutOrder), oldest account first. Users beyond the palette's size get
// none until a colour frees up.
export async function assignMissingUserColors(): Promise<void> {
  await sql`
    WITH free AS (
      SELECT color, row_number() OVER (ORDER BY position) AS n
      FROM unnest(${handOutOrder as string[]}::text[]) WITH ORDINALITY AS palette (color, position)
      WHERE color NOT IN (SELECT color FROM user_profiles WHERE color IS NOT NULL)
    ),
    uncoloured AS (
      SELECT u.id, row_number() OVER (ORDER BY u."createdAt", u.id) AS n
      FROM neon_auth."user" AS u
      LEFT JOIN user_profiles AS p ON p.user_id = u.id
      WHERE p.color IS NULL
    )
    INSERT INTO user_profiles (user_id, color)
    SELECT uncoloured.id, free.color
    FROM uncoloured JOIN free USING (n)
    ON CONFLICT (user_id) DO UPDATE SET color = EXCLUDED.color
    WHERE user_profiles.color IS NULL
  `;
}
