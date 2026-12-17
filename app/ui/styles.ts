// Shared Tailwind class strings. Keep full class names here (no string-built
// fragments like `bg-${color}`) so Tailwind can still find them when it scans.

// Full-height dark backdrop that centers its content
export const screen = 'flex min-h-screen flex-col items-center justify-center bg-gray-900';

// Home page: row of rounded buttons/links
export const buttonRow = 'flex flex-col gap-4 text-base font-medium sm:flex-row';

const pill =
  'flex h-12 w-full items-center justify-center rounded-full px-5 transition-colors md:w-[158px]';

export const pillPrimary = `${pill} gap-2 bg-foreground text-background hover:bg-[#383838] dark:hover:bg-[#ccc]`;

export const pillSecondary = `${pill} border border-solid border-black/[.08] hover:border-transparent hover:bg-black/[.04] dark:border-white/[.145] dark:hover:bg-[#1a1a1a]`;
