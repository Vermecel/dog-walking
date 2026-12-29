'use client';

import { useId, useOptimistic, useTransition } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { isViewAs, viewAsChoices } from '@/lib/roles';
import { setViewAs } from './actions';

type RoleNames = Dictionary['roles'];
type ViewAsSelectProps = { current: keyof RoleNames; label: string; roleNames: RoleNames };

export function ViewAsSelect({ current, label, roleNames }: ViewAsSelectProps) {
  const id = useId();
  const [shown, setShown] = useOptimistic(current);
  const [isPending, startTransition] = useTransition();

  function pick(value: string) {
    const viewAs = isViewAs(value) ? value : null;
    startTransition(async () => {
      setShown(viewAs ?? 'developer');
      await setViewAs(viewAs);
    });
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <select
        id={id}
        value={shown}
        onChange={(event) => pick(event.target.value)}
        disabled={isPending}
        className="rounded-md bg-white px-2 py-1 text-gray-900 outline-1 outline-gray-300 focus:outline-2 focus:outline-indigo-500 dark:bg-gray-800 dark:text-white dark:outline-white/10"
      >
        {/* Their own role first */}
        {(['developer', ...viewAsChoices] as const).map((choice) => (
          <option key={choice} value={choice}>
            {roleNames[choice]}
          </option>
        ))}
      </select>
    </div>
  );
}
