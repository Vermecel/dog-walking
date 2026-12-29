'use client';

import { useState, useTransition } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { card, mutedText, smallButton, smallDangerButton } from '@/app/ui/styles';
import { deleteEntries } from './actions';

type EntryListProps = {
  // Texts are made on the server, in the page's language
  entries: { id: string; assigned: boolean; label: string; details: string }[];
  canDelete: boolean;
  text: Dictionary['changeLog'];
  errors: Dictionary['errors'];
};

// The change log's entries; developers can select and delete them
export function EntryList({ entries, canDelete, text, errors }: EntryListProps) {
  const [picked, setPicked] = useState<string[]>([]);
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Only what's on screen counts (entries may be gone after a refresh)
  const selected = entries.map((entry) => entry.id).filter((id) => picked.includes(id));
  const pick = (ids: string[]) => {
    setPicked(ids);
    setIsConfirming(false);
    setError(null);
  };

  const remove = () =>
    startTransition(async () => {
      const result = await deleteEntries(selected);
      if (result.ok) pick([]);
      else setError(errors[result.code]);
    });

  return (
    <section className={card}>
      {canDelete && (
        <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={selected.length === entries.length}
              onChange={(event) => pick(event.target.checked ? entries.map((entry) => entry.id) : [])}
              className="size-4 cursor-pointer"
            />
            {text.selectAll}
          </label>
          {selected.length > 0 && (
            <div className="flex gap-2">
              {isConfirming ? (
                <>
                  <button type="button" onClick={() => setIsConfirming(false)} disabled={isPending} className={smallButton}>
                    {text.cancel}
                  </button>
                  <button type="button" onClick={remove} disabled={isPending} className={smallDangerButton}>
                    {isPending ? text.deleting : text.deleteConfirm.replace('{count}', String(selected.length))}
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setIsConfirming(true)} className={smallDangerButton}>
                  {text.delete}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-500">
          {error}
        </p>
      )}

      <ul className="flex flex-col divide-y divide-gray-200 dark:divide-white/10">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-start gap-3 py-3 text-sm first:pt-0 last:pb-0">
            {canDelete && (
              <input
                type="checkbox"
                aria-label={text.select.replace('{entry}', () => entry.label)}
                checked={picked.includes(entry.id)}
                onChange={(event) => pick(event.target.checked ? [...picked, entry.id] : picked.filter((id) => id !== entry.id))}
                className="mt-0.5 size-4 shrink-0 cursor-pointer"
              />
            )}
            <span
              aria-hidden
              className={`w-3 shrink-0 text-center font-bold ${
                entry.assigned ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
              }`}
            >
              {entry.assigned ? '+' : '−'}
            </span>
            <div className="min-w-0">
              <p className="break-words">{entry.label}</p>
              <p className={mutedText}>{entry.details}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
