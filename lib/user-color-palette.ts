// The colour palette. Safe to import from browser code (no database access);
// lib/user-colors.ts holds the database side, app/ui/user-color-styles.ts the
// Tailwind classes for each colour.
//
// 20 colours, picked from Tailwind's palette by measuring perceived colour
// difference (OKLab distance) and keeping the set whose closest pair is as far
// apart as possible: about 15 units, where the old 12-colour palette's closest
// pair was 6 (and its pale backgrounds under 2). More colours shrink that gap,
// so think twice before adding one. Red, orange, yellow, green and blue were
// kept on purpose, as the easiest colours to name.

// Ids as stored in user_profiles.color, in rainbow order (the colour picker's)
export const userColors = [
  'red', // red-600
  'dark-red', // red-900
  'orange', // orange-500
  'yellow', // yellow-400
  'ochre', // yellow-700
  'lime', // lime-500
  'olive', // lime-800
  'mint', // green-300
  'green', // green-600
  'turquoise', // cyan-600
  'deep-teal', // cyan-900
  'light-blue', // sky-300
  'blue', // blue-600
  'periwinkle', // indigo-400
  'navy', // indigo-800
  'purple', // purple-600
  'orchid', // fuchsia-400
  'plum', // fuchsia-800
  'pink', // pink-500
  'light-pink', // rose-300
] as const;

export type UserColor = (typeof userColors)[number];

// The order new accounts get colours in: the easiest to tell apart and to
// name first, so a small group gets the clearest set
export const handOutOrder: readonly UserColor[] = [
  'red', 'blue', 'yellow', 'green', 'purple', 'orange', 'light-blue', 'pink', 'navy', 'mint',
  'dark-red', 'turquoise', 'lime', 'plum', 'ochre', 'periwinkle', 'light-pink', 'deep-teal', 'olive', 'orchid',
];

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
