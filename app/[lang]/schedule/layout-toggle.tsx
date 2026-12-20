'use client';

import { useOptimistic, useTransition } from 'react';
import type { WeekLayout } from '@/lib/week-layout';
import { setWeekLayout } from './actions';

type LayoutText = { layout: string; layoutAuto: string; layoutColumns: string; layoutRows: string };

// Auto / side by side / below each other, for the week view. The choice is
// saved in a cookie (see setWeekLayout); the button shows it straight away.
export function LayoutToggle({ layout, text }: { layout: WeekLayout; text: LayoutText }) {
  const [shown, setShown] = useOptimistic(layout);
  const [, startTransition] = useTransition();

  const options: { value: WeekLayout; label: string; title: string }[] = [
    { value: 'auto', label: text.layoutAuto, title: text.layoutAuto },
    { value: 'columns', label: '↔', title: text.layoutColumns },
    { value: 'rows', label: '↕', title: text.layoutRows },
  ];

  return (
    <div role="group" aria-label={text.layout} className="flex rounded-md outline-1 outline-gray-300 dark:outline-white/10">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-label={option.title}
          aria-pressed={option.value === shown}
          onClick={() =>
            startTransition(async () => {
              setShown(option.value);
              await setWeekLayout(option.value);
            })
          }
          className={`px-3 py-1.5 text-sm/6 font-semibold first:rounded-l-md last:rounded-r-md ${
            option.value === shown ? 'bg-indigo-600 text-white dark:bg-indigo-500' : 'hover:bg-gray-100 dark:hover:bg-white/5'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
