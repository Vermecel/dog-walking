'use client';

import { useId, useOptimistic, useState, useTransition } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { bowelKinds, noBowelCounts, pressBowelKind, type BowelCounts, type BowelKind } from '@/lib/bowel-kinds';
import { clearBowel, pressBowel } from './actions';

export type BowelText = Pick<
  Dictionary['schedule'],
  'bowelTitle' | 'bowelKinds' | 'clear' | 'clearDog' | 'bowelTooEarly' | 'bowelFailed'
>;

type Change = { dogId: number; kind: BowelKind | 'clear' };

type BowelMovementsProps = {
  date: string; // YYYY-MM-DD
  walkTimeId: number;
  dogs: { id: number; name: string }[];
  counts: Record<number, BowelCounts>; // by dog id; missing = nothing entered
  tooEarly: boolean; // the walk is after today: can't be filled in yet
  text: BowelText;
};

// Per dog, a button per kind of bowel movement. Each press counts one more
// (urine switches on or off) and is saved straight away; Clear empties that
// dog's entries for this walk. Presses show at once and the saved numbers
// replace them when the server answers.
export function BowelMovements({ date, walkTimeId, dogs, counts, tooEarly, text }: BowelMovementsProps) {
  const titleId = useId();
  const [shown, apply] = useOptimistic(counts, (state, change: Change) => ({
    ...state,
    [change.dogId]: change.kind === 'clear' ? noBowelCounts : pressBowelKind(state[change.dogId] ?? noBowelCounts, change.kind),
  }));
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  function run(change: Change) {
    setFailed(false);
    startTransition(async () => {
      apply(change);
      const input = { date, walkTimeId, dogId: change.dogId };
      const result = change.kind === 'clear' ? await clearBowel(input) : await pressBowel({ ...input, kind: change.kind });
      if (!result.ok) setFailed(true);
    });
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 border-t border-gray-200 pt-4 dark:border-white/10">
      <h3 id={titleId} className="text-sm font-semibold">
        {text.bowelTitle}
      </h3>
      {tooEarly && <p className="text-sm text-gray-500 dark:text-gray-400">{text.bowelTooEarly}</p>}

      {dogs.map((dog) => {
        const dogCounts = shown[dog.id] ?? noBowelCounts;
        const anything = bowelKinds.some((kind) => dogCounts[kind] > 0);
        return (
          <div key={dog.id} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{dog.name}</span>
              <button
                type="button"
                onClick={() => run({ dogId: dog.id, kind: 'clear' })}
                disabled={tooEarly || !anything}
                aria-label={text.clearDog.replace('{dog}', dog.name)}
                className="rounded-md px-2 py-0.5 text-xs font-semibold outline-1 outline-gray-300 hover:bg-gray-100 disabled:opacity-40 dark:outline-white/10 dark:hover:bg-white/5"
              >
                {text.clear}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {bowelKinds.map((kind) => {
                const count = dogCounts[kind];
                const label = text.bowelKinds[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => run({ dogId: dog.id, kind })}
                    disabled={tooEarly}
                    // Urine is on/off; the rest say how many so far
                    aria-pressed={kind === 'urine' ? count > 0 : undefined}
                    aria-label={kind === 'urine' ? label : `${label}: ${count}`}
                    className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm outline-1 disabled:opacity-50 ${
                      count > 0
                        ? 'bg-indigo-50 outline-2 outline-indigo-500 dark:bg-indigo-500/15'
                        : 'outline-gray-300 hover:bg-gray-100 dark:outline-white/10 dark:hover:bg-white/5'
                    }`}
                  >
                    <span>{label}</span>
                    {count > 0 && (
                      <span aria-hidden="true" className="text-xs font-semibold tabular-nums">
                        {kind === 'urine' ? '✓' : `${count}×`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {failed && (
        <p className="text-sm text-red-500" role="alert">
          {text.bowelFailed}
        </p>
      )}
    </section>
  );
}
