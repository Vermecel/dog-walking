// Shared Tailwind class strings. Keep full class names here (no string-built
// fragments like `bg-${color}`) so Tailwind can still find them when it scans.

// Full-height dark page that stacks its content in the centre
export const screen = 'flex min-h-screen flex-col items-center justify-center gap-5 bg-gray-900';

export const heading = 'mt-10 w-sm text-center text-2xl/9 font-bold text-white';

const button =
  'flex w-sm justify-center rounded-md px-3 py-1.5 text-sm/6 font-semibold text-white';

export const buttonPrimary = `${button} bg-indigo-500 hover:bg-indigo-400`;

export const buttonSecondary = `${button} outline-1 outline-white/10 hover:bg-white/5`;
