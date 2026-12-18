import type { UserColor } from '@/lib/user-color-palette';

// Classes for a walk block, per user colour, in light and dark mode: a tinted
// background, readable text and a strong left edge. Written out in full so
// Tailwind can find them (no `bg-${color}-100`).
export const userColorStyles: Record<UserColor, string> = {
  rose: 'border-rose-500 bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-100',
  emerald: 'border-emerald-500 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100',
  amber: 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100',
  sky: 'border-sky-500 bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100',
  violet: 'border-violet-500 bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-100',
  orange: 'border-orange-500 bg-orange-100 text-orange-900 dark:bg-orange-500/20 dark:text-orange-100',
  teal: 'border-teal-500 bg-teal-100 text-teal-900 dark:bg-teal-500/20 dark:text-teal-100',
  pink: 'border-pink-500 bg-pink-100 text-pink-900 dark:bg-pink-500/20 dark:text-pink-100',
  lime: 'border-lime-500 bg-lime-100 text-lime-900 dark:bg-lime-500/20 dark:text-lime-100',
  cyan: 'border-cyan-500 bg-cyan-100 text-cyan-900 dark:bg-cyan-500/20 dark:text-cyan-100',
  fuchsia: 'border-fuchsia-500 bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-500/20 dark:text-fuchsia-100',
  blue: 'border-blue-500 bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-100',
};

// A solid dot of the user's colour (in the assign dialog)
export const userSwatchStyles: Record<UserColor, string> = {
  rose: 'bg-rose-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  orange: 'bg-orange-500',
  teal: 'bg-teal-500',
  pink: 'bg-pink-500',
  lime: 'bg-lime-500',
  cyan: 'bg-cyan-500',
  fuchsia: 'bg-fuchsia-500',
  blue: 'bg-blue-500',
};

export const unassignedSwatchStyle = 'border-2 border-dashed border-gray-400 dark:border-gray-500';

// An unassigned slot: neutral grey, with a dashed edge
export const unassignedStyle =
  'border-dashed border-gray-400 bg-gray-100 text-gray-600 dark:border-gray-500 dark:bg-white/5 dark:text-gray-400';
