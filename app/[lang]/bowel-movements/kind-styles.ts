import type { BowelKind } from '@/lib/bowel-kinds';

// Colours of the bowel movements, in the week's tables and the month's graph. Stool
// goes from dark to light as it gets looser; these steps were checked for telling
// them apart (also when colour-blind) on the light and the dark background. Urine
// has none: only its absence is shown.
export const kindStyles: Record<Exclude<BowelKind, 'urine'>, string> = {
  solid: 'bg-amber-900 text-white dark:bg-amber-800',
  soft: 'bg-amber-700 text-white dark:bg-amber-600 dark:text-black',
  diarrhoea: 'bg-amber-500 text-black dark:bg-amber-400',
  constipation: 'bg-purple-600 text-white dark:bg-purple-500 dark:text-black',
};

// What's missing is marked in red. In the week's tables: a pale label (red for stool,
// yellow for urine) with red letters and a red outline.
const missingLabel = 'font-semibold text-red-700 outline-1 outline-red-500';
export const missingLabelStyles = {
  noStool: `${missingLabel} bg-red-50 dark:bg-red-500/15 dark:text-red-300`,
  noUrine: `${missingLabel} bg-yellow-100 dark:bg-yellow-600/40 dark:text-red-200`,
};

// In the month's graph: a piece of a bar with a red top and bottom edge, faded red
// inside for stool and yellow for urine. --edge is how thick the edges are: thinner
// in the small squares of the legend.
const missingPiece = 'border-y-(length:--edge) border-red-500';
export const missingPieceStyles = {
  noStool: `${missingPiece} bg-red-500/40`,
  noUrine: `${missingPiece} bg-yellow-300`,
};

export const notRecordedStyle = 'bg-gray-300 dark:bg-gray-600';
