import type { UserColor } from '@/lib/user-color-palette';

// Tailwind classes per user colour (see lib/user-color-palette.ts for why
// these 20). Written out in full so Tailwind can find them (no `bg-${color}`).
// The same in light and dark mode: solid colours stay easy to tell apart on
// either background, where pale tints all start to look alike.

// A walk block or avatar: solid fill, with white or near-black text,
// whichever contrasts more (every colour passes WCAG AA: 4.5:1 or better)
export const userFillStyles: Record<UserColor, string> = {
  red: 'border-red-600 bg-red-600 text-white',
  'dark-red': 'border-red-900 bg-red-900 text-white',
  orange: 'border-orange-500 bg-orange-500 text-gray-950',
  yellow: 'border-yellow-400 bg-yellow-400 text-gray-950',
  ochre: 'border-yellow-700 bg-yellow-700 text-white',
  lime: 'border-lime-500 bg-lime-500 text-gray-950',
  olive: 'border-lime-800 bg-lime-800 text-white',
  mint: 'border-green-300 bg-green-300 text-gray-950',
  green: 'border-green-600 bg-green-600 text-gray-950',
  turquoise: 'border-cyan-600 bg-cyan-600 text-gray-950',
  'deep-teal': 'border-cyan-900 bg-cyan-900 text-white',
  'light-blue': 'border-sky-300 bg-sky-300 text-gray-950',
  blue: 'border-blue-600 bg-blue-600 text-white',
  periwinkle: 'border-indigo-400 bg-indigo-400 text-gray-950',
  navy: 'border-indigo-800 bg-indigo-800 text-white',
  purple: 'border-purple-600 bg-purple-600 text-white',
  orchid: 'border-fuchsia-400 bg-fuchsia-400 text-gray-950',
  plum: 'border-fuchsia-800 bg-fuchsia-800 text-white',
  pink: 'border-pink-500 bg-pink-500 text-gray-950',
  'light-pink': 'border-rose-300 bg-rose-300 text-gray-950',
};

// A solid dot of the user's colour (colour picker, walker list, dropdown)
export const userSwatchStyles: Record<UserColor, string> = {
  red: 'bg-red-600',
  'dark-red': 'bg-red-900',
  orange: 'bg-orange-500',
  yellow: 'bg-yellow-400',
  ochre: 'bg-yellow-700',
  lime: 'bg-lime-500',
  olive: 'bg-lime-800',
  mint: 'bg-green-300',
  green: 'bg-green-600',
  turquoise: 'bg-cyan-600',
  'deep-teal': 'bg-cyan-900',
  'light-blue': 'bg-sky-300',
  blue: 'bg-blue-600',
  periwinkle: 'bg-indigo-400',
  navy: 'bg-indigo-800',
  purple: 'bg-purple-600',
  orchid: 'bg-fuchsia-400',
  plum: 'bg-fuchsia-800',
  pink: 'bg-pink-500',
  'light-pink': 'bg-rose-300',
};

export const unassignedSwatchStyle = 'border-2 border-dashed border-gray-400 dark:border-gray-500';

// An unassigned slot: neutral grey, with a dashed edge
export const unassignedStyle =
  'border-dashed border-gray-400 bg-gray-100 text-gray-600 dark:border-gray-500 dark:bg-white/5 dark:text-gray-400';
