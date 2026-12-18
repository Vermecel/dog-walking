// The colour palette. Safe to import from browser code (no database access);
// lib/user-colors.ts holds the database side.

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
