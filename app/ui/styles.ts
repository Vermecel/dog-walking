// Shared Tailwind class strings. Keep full class names here (no string-built
// fragments like `bg-${color}`) so Tailwind can still find them when it scans.
// Each style lists its light colours first, then its `dark:` ones.

// Full-height page that stacks its content in the centre
export const screen =
  'flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-50 dark:bg-gray-900';

// Full-height page with content from the top (leaves room for the toggles)
export const page =
  'min-h-screen bg-gray-50 px-4 pt-20 pb-10 text-gray-900 dark:bg-gray-900 dark:text-white';

export const heading =
  'mt-10 w-sm text-center text-2xl/9 font-bold text-gray-900 dark:text-white';

export const mutedText = 'text-gray-500 dark:text-gray-400';

const button = 'flex w-sm justify-center rounded-md px-3 py-1.5 text-sm/6 font-semibold';

export const buttonPrimary = `${button} bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400`;

export const buttonSecondary = `${button} text-gray-900 outline-1 outline-gray-300 hover:bg-gray-100 dark:text-white dark:outline-white/10 dark:hover:bg-white/5`;

// Small round buttons in the top-right corner (language and theme toggles)
export const iconButton =
  'flex size-10 items-center justify-center rounded-full text-sm font-semibold text-gray-600 outline-1 outline-gray-300 hover:bg-gray-100 dark:text-gray-300 dark:outline-white/10 dark:hover:bg-white/5';

export const label = 'block text-sm font-medium text-gray-900 dark:text-gray-100';

export const input =
  'block w-full rounded-md bg-white px-2 py-1.5 text-gray-900 outline-1 outline-gray-300 placeholder:text-gray-400 focus:outline-indigo-500 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:placeholder:text-gray-500';

// Small outlined button or link (schedule navigation, sign out, cancel)
export const smallButton =
  'rounded-md px-3 py-1.5 text-sm/6 font-semibold outline-1 outline-gray-300 hover:bg-gray-100 disabled:opacity-50 dark:outline-white/10 dark:hover:bg-white/5';

// Small filled buttons: the main action of a form or dialog, and a destructive one
export const smallPrimaryButton =
  'rounded-md bg-indigo-600 px-3 py-1.5 text-sm/6 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400';
export const smallDangerButton =
  'rounded-md bg-red-600 px-3 py-1.5 text-sm/6 font-semibold text-white hover:bg-red-500 disabled:opacity-50 dark:bg-red-500 dark:hover:bg-red-400';

// A row of joined buttons or links where one is chosen (Week/Month, layout):
// the row, and each item in it
export const segmentGroup = 'flex rounded-md outline-1 outline-gray-300 dark:outline-white/10';
export const segment = (chosen: boolean) =>
  `px-3 py-1.5 text-sm/6 font-semibold first:rounded-l-md last:rounded-r-md ${
    chosen ? 'bg-indigo-600 text-white dark:bg-indigo-500' : 'hover:bg-gray-100 dark:hover:bg-white/5'
  }`;

// A radio button with its label as a selectable panel (role, availability level)
export const radioPanel =
  'flex cursor-pointer gap-3 rounded-md p-3 outline-1 outline-gray-200 has-checked:bg-indigo-50 has-checked:outline-2 has-checked:outline-indigo-500 dark:outline-white/10 dark:has-checked:bg-indigo-500/10';

// A white (dark: faintly lighter) panel with a border, for page sections
export const card =
  'rounded-lg border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5';
