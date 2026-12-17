'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { unassignedSwatchStyle, userSwatchStyles } from '@/app/ui/user-color-styles';
import type { ScheduleUser } from '@/lib/users';
import { assignWalk } from './actions';

// One walk on one day, as the dialog needs it
export type Slot = {
  date: string; // "2026-12-18"
  dayLabel: string; // "Friday 18 December", in the page's language
  walkTimeId: number;
  time: string; // "07:30"
  assigneeId: string | null;
};

const OpenPicker = createContext<(slot: Slot) => void>(() => {});

type PickerText = Pick<Dictionary['schedule'], 'pickTitle' | 'unassigned' | 'cancel' | 'saveFailed'>;

// Wraps the calendar: provides the one dialog that every WalkSlot opens
export function AssignPicker({ users, text, children }: { users: ScheduleUser[]; text: PickerText; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const open = useCallback((newSlot: Slot) => {
    setFailed(false);
    setSlot(newSlot);
  }, []);

  // Show the dialog once it has the chosen slot's content
  useEffect(() => {
    if (slot && !dialog.current?.open) dialog.current?.showModal();
  }, [slot]);

  function choose(userId: string | null) {
    if (!slot) return;
    if (userId === slot.assigneeId) {
      dialog.current?.close();
      return;
    }
    startTransition(async () => {
      const result = await assignWalk({ date: slot.date, walkTimeId: slot.walkTimeId, userId });
      // On success the schedule re-renders with the change (see the action)
      if (result.ok) dialog.current?.close();
      else setFailed(true);
    });
  }

  return (
    <OpenPicker value={open}>
      {children}

      <dialog
        ref={dialog}
        aria-labelledby="assign-title"
        onClose={() => setSlot(null)}
        // Don't close (Escape) while saving
        onCancel={(event) => isPending && event.preventDefault()}
        // A click on the dimmed backdrop lands on the <dialog> itself: close
        onClick={(event) => event.target === event.currentTarget && !isPending && dialog.current?.close()}
        className="m-auto w-full max-w-xs rounded-xl bg-white text-gray-900 shadow-xl outline-1 outline-gray-200 backdrop:bg-black/40 dark:bg-gray-800 dark:text-white dark:outline-white/10"
      >
        {slot && (
          <div className="flex flex-col gap-4 p-5">
            <div>
              <h2 id="assign-title" className="text-lg font-bold">
                {slot.dayLabel} · {slot.time}
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">{text.pickTitle}</p>
            </div>

            <ul className="flex flex-col gap-1" aria-busy={isPending}>
              {users.map((user) => (
                <li key={user.id}>
                  <Option
                    label={user.name}
                    swatch={userSwatchStyles[user.color]}
                    selected={slot.assigneeId === user.id}
                    disabled={isPending}
                    onChoose={() => choose(user.id)}
                  />
                </li>
              ))}
              <li>
                <Option
                  label={text.unassigned}
                  swatch={unassignedSwatchStyle}
                  selected={slot.assigneeId === null}
                  disabled={isPending}
                  onChoose={() => choose(null)}
                  italic
                />
              </li>
            </ul>

            {failed && <p className="text-sm text-red-500" role="alert">{text.saveFailed}</p>}

            <button
              type="button"
              onClick={() => dialog.current?.close()}
              disabled={isPending}
              className="self-end rounded-md px-3 py-1.5 text-sm/6 font-semibold outline-1 outline-gray-300 hover:bg-gray-100 dark:outline-white/10 dark:hover:bg-white/5"
            >
              {text.cancel}
            </button>
          </div>
        )}
      </dialog>
    </OpenPicker>
  );
}

type OptionProps = {
  label: string;
  swatch: string;
  selected: boolean;
  disabled: boolean;
  onChoose: () => void;
  italic?: boolean;
};

function Option({ label, swatch, selected, disabled, onChoose, italic = false }: OptionProps) {
  return (
    <button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      aria-pressed={selected}
      className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium hover:bg-gray-100 disabled:opacity-60 aria-pressed:bg-gray-100 dark:hover:bg-white/5 dark:aria-pressed:bg-white/10"
    >
      <span className={`size-3.5 shrink-0 rounded-full ${swatch}`} aria-hidden="true" />
      <span className={`flex-1 truncate ${italic ? 'italic' : ''}`}>{label}</span>
      {selected && <span aria-hidden="true">✓</span>}
    </button>
  );
}

// A walk block that opens the dialog for its slot when clicked
export function WalkSlot({ slot, className, children }: { slot: Slot; className: string; children: ReactNode }) {
  const open = useContext(OpenPicker);
  return (
    <button
      type="button"
      onClick={() => open(slot)}
      aria-haspopup="dialog"
      className={`w-full text-left hover:brightness-95 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:brightness-125 ${className}`}
    >
      {children}
    </button>
  );
}
