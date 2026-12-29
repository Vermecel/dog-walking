'use client';

import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { Dialog } from '@/app/ui/dialog';
import { segment, segmentGroup, smallButton } from '@/app/ui/styles';
import { bowelKey, type BowelCounts } from '@/lib/bowel-kinds';
import { BowelMovements } from '../schedule/bowel-movements';
import type { BowelText } from '../schedule/picker-text';

// A day, and the walks on it you may enter something for
export type EntryDay = { iso: string; label: string; walks: { id: number; time: string }[] };
type Chosen = { day: EntryDay; walkId: number };

const OpenEntry = createContext<(chosen: Chosen) => void>(() => {});

type EntryDialogProps = {
  dogs: { id: number; name: string }[];
  movements: Record<string, BowelCounts>; // by bowelKey
  text: BowelText & { close: string; walk: string };
  children: ReactNode;
};

// Wraps the tables or graphs: provides the one dialog that every EntryButton
// opens, with the same buttons per dog as the schedule's dialog
export function EntryDialog({ dogs, movements, text, children }: EntryDialogProps) {
  const titleId = useId();
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const close = () => setChosen(null);

  return (
    <OpenEntry value={setChosen}>
      {children}
      <Dialog open={chosen !== null} onClose={close} labelledBy={titleId}>
        {chosen && (
          <div className="flex flex-col gap-4 p-5">
            <h2 id={titleId} className="text-lg font-bold first-letter:uppercase">
              {chosen.day.label}
            </h2>
            <div role="group" aria-label={text.walk} className={`${segmentGroup} self-start`}>
              {chosen.day.walks.map((walk) => (
                <button
                  key={walk.id}
                  type="button"
                  aria-pressed={walk.id === chosen.walkId}
                  onClick={() => setChosen({ ...chosen, walkId: walk.id })}
                  className={segment(walk.id === chosen.walkId)}
                >
                  {walk.time}
                </button>
              ))}
            </div>
            <BowelMovements
              key={`${chosen.day.iso}|${chosen.walkId}`}
              date={chosen.day.iso}
              walkTimeId={chosen.walkId}
              dogs={dogs}
              // From the page's current data (it refreshes after each change)
              counts={Object.fromEntries(
                dogs.flatMap((dog) => {
                  const counts = movements[bowelKey(chosen.day.iso, chosen.walkId, dog.id)];
                  return counts ? [[dog.id, counts]] : [];
                }),
              )}
              tooEarly={false} // walks still to come have no button
              text={text}
            />
            <button type="button" onClick={close} className={`${smallButton} self-end`}>
              {text.close}
            </button>
          </div>
        )}
      </Dialog>
    </OpenEntry>
  );
}

type EntryButtonProps = Chosen & { label?: string; className: string; children: ReactNode };

export function EntryButton({ day, walkId, label, className, children }: EntryButtonProps) {
  const open = useContext(OpenEntry);
  return (
    <button
      type="button"
      onClick={() => open({ day, walkId })}
      aria-haspopup="dialog"
      aria-label={label}
      className={`hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-white/5 ${className}`}
    >
      {children}
    </button>
  );
}
