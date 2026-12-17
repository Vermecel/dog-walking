import { sql } from './db';

// The colours users can get, in the order they're handed out. Names match
// Tailwind's colour names; app/ui/user-color-styles.ts holds the classes for each.
export const userColors = [
  'rose',
  'emerald',
  'amber',
  'sky',
  'violet',
  'orange',
  'teal',
  'pink',
  'lime',
  'cyan',
  'fuchsia',
  'blue',
] as const;

export type UserColor = (typeof userColors)[number];

export function isUserColor(value: unknown): value is UserColor {
  return (userColors as readonly unknown[]).includes(value);
}

// A user's stored colour, or, if they have none (only possible once every
// palette colour is taken), one picked from their id so it stays the same
export function userColorOrFallback(stored: unknown, userId: string): UserColor {
  if (isUserColor(stored)) return stored;
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return userColors[hash % userColors.length];
}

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
