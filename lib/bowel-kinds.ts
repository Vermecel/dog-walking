// What can be entered per dog per walk (browser-safe; stored by
// lib/bowel-movements.ts). Each is a count; urine works as on/off for now.

export const bowelKinds = ['solid', 'soft', 'diarrhoea', 'constipation', 'urine'] as const;
export type BowelKind = (typeof bowelKinds)[number];

export type BowelCounts = Record<BowelKind, number>;

export const noBowelCounts: BowelCounts = { solid: 0, soft: 0, diarrhoea: 0, constipation: 0, urine: 0 };

export function isBowelKind(value: unknown): value is BowelKind {
  return (bowelKinds as readonly unknown[]).includes(value);
}

// One button press: counts go up by one; urine switches on or off
export function pressBowelKind(counts: BowelCounts, kind: BowelKind): BowelCounts {
  return { ...counts, [kind]: kind === 'urine' ? (counts.urine > 0 ? 0 : 1) : counts[kind] + 1 };
}

// Whether anything was entered (clicking urine on and off again leaves zeros)
export const hasEntries = (counts: BowelCounts | undefined) => !!counts && bowelKinds.some((kind) => counts[kind] > 0);

// Whether there was any stool. Constipation isn't: it's trying without result.
export const hasStool = (counts: BowelCounts) => counts.solid + counts.soft + counts.diarrhoea > 0;

// A dog's entries for one walk, keyed "YYYY-MM-DD|walkTimeId|dogId"
export const bowelKey = (date: string, walkTimeId: number, dogId: number) => `${date}|${walkTimeId}|${dogId}`;
