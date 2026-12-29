import { bowelKey, bowelKinds, hasEntries, hasStool, noBowelCounts, type BowelCounts } from '@/lib/bowel-kinds';
import type { Dictionary } from '../dictionaries';

export type BowelPageText = Dictionary['bowelMovements'];

// One walk as the page needs it, the same for every dog
export type WalkInfo = {
  id: number; // the walk time's
  time: string; // "09:00"
  upcoming: boolean;
  canRecord: boolean; // whether you may enter bowel movements on it
};
export type DayInfo = {
  iso: string; // "2026-12-28"
  label: string; // "Mon 28 Dec"
  dayOfMonth: number;
  isToday: boolean;
  walks: WalkInfo[];
};

// A dog's counts are null if nothing was recorded for any dog
export type DogWalk = WalkInfo & { counts: BowelCounts | null };
export type DogDay = Omit<DayInfo, 'walks'> & { walks: DogWalk[] };

// What one dog did on each walk. An entry for one dog means the walk was
// recorded for all of them: a dog without entries then did nothing (all zero).
export function dogDays(
  dogId: number,
  dogs: { id: number }[],
  days: DayInfo[],
  movements: Record<string, BowelCounts>, // by bowelKey
): DogDay[] {
  return days.map((day) => ({
    ...day,
    walks: day.walks.map((walk) => {
      const of = (id: number) => movements[bowelKey(day.iso, walk.id, id)];
      const recorded = dogs.some(({ id }) => hasEntries(of(id)));
      return { ...walk, counts: recorded ? (of(dogId) ?? noBowelCounts) : null };
    }),
  }));
}

export const recordedCounts = (walks: DogWalk[]) => walks.flatMap(({ counts }) => (counts ? [counts] : []));

// Adds up one number over a list
export const sumOf = <T>(items: readonly T[], count: (item: T) => number) =>
  items.reduce((total, item) => total + count(item), 0);

// What to show for a recorded walk, in order: what was entered and what's missing
export function walkParts(counts: BowelCounts, text: BowelPageText) {
  return [
    ...(hasStool(counts) ? [] : [{ kind: 'noStool' as const, label: text.noStool }]),
    ...bowelKinds
      .filter((kind) => counts[kind] > 0)
      .map((kind) => ({ kind, label: text.kinds[kind] + (counts[kind] > 1 ? ` ${counts[kind]}×` : '') })),
    ...(counts.urine > 0 ? [] : [{ kind: 'noUrine' as const, label: text.noUrine }]),
  ];
}
