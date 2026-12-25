import type { Dictionary } from '@/app/[lang]/dictionaries';

// The schedule texts the walk dialog uses (assign.tsx, bowel-movements.tsx).
// Only these are sent to the browser. A plain module, not 'use client', so
// the server page can use the list too.
const pickerKeys = [
  'pickTitle',
  'walker',
  'search',
  'noMatches',
  'unassigned',
  'note',
  'notePlaceholder',
  'noteNeedsWalker',
  'save',
  'saving',
  'cancel',
  'close',
  'saveFailed',
  'slotTaken',
  'cantWalk',
  'usuallyCantWalk',
  'walkerUnavailable',
  'secondWalker',
  'noSecondWalker',
  'bowelTitle',
  'bowelKinds',
  'clear',
  'clearDog',
  'bowelTooEarly',
  'bowelFailed',
] as const;

type ScheduleText = Dictionary['schedule'];
export type PickerText = Pick<ScheduleText, (typeof pickerKeys)[number]>;
export type BowelText = Pick<PickerText, 'bowelTitle' | 'bowelKinds' | 'clear' | 'clearDog' | 'bowelTooEarly' | 'bowelFailed'>;

export function pickPickerText(text: ScheduleText): PickerText {
  return Object.fromEntries(pickerKeys.map((key) => [key, text[key]])) as PickerText;
}
