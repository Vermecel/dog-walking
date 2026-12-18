import { sql } from './db';
import { userColors } from './user-color-palette';

export { isUserColor, userColorOrFallback, userColors, type UserColor } from './user-color-palette';

// Gives every user without a colour the first colour nobody has yet, oldest
// account first. Users beyond the palette's size get none until a colour frees up.
export async function assignMissingUserColors(): Promise<void> {
  await sql`
    WITH free AS (
      SELECT color, row_number() OVER (ORDER BY position) AS n
      FROM unnest(${userColors as unknown as string[]}::text[]) WITH ORDINALITY AS palette (color, position)
      WHERE color NOT IN (SELECT color FROM user_colors)
    ),
    uncoloured AS (
      SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS n
      FROM neon_auth."user" AS u
      WHERE NOT EXISTS (SELECT 1 FROM user_colors AS c WHERE c.user_id = u.id)
    )
    INSERT INTO user_colors (user_id, color)
    SELECT uncoloured.id, free.color
    FROM uncoloured JOIN free USING (n)
    ON CONFLICT DO NOTHING
  `;
}
