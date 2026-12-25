'use client';

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { NOTE_MAX_LENGTH } from '@/lib/notes';
import type { ScheduleUser } from '@/lib/users';
import { assignWalk } from './actions';
import { UserCombobox } from './user-combobox';

// One walk on one day, as the dialog needs it
export type Slot = {
  date: string; // "2026-12-18"
  dayLabel: string; // "Friday 18 December", in the page's language
  walkTimeId: number;
  time: string; // "07:30"
  assigneeId: string | null;
  secondId: string | null; // optional second walker
  note: string | null;
  unavailableIds: string[]; // people who can't walk this date (can't be picked)
  usuallyUnavailableIds: string[]; // weekly unavailability (can still be picked)
};

export type PickerText = Pick<
  Dictionary['schedule'],
  | 'pickTitle'
  | 'walker'
  | 'search'
  | 'noMatches'
  | 'unassigned'
  | 'note'
  | 'notePlaceholder'
  | 'noteNeedsWalker'
  | 'save'
  | 'saving'
  | 'cancel'
  | 'saveFailed'
  | 'slotTaken'
  | 'cantWalk'
  | 'usuallyCantWalk'
  | 'walkerUnavailable'
  | 'secondWalker'
  | 'noSecondWalker'
>;

type PickerContext = { open: (slot: Slot) => void; canReassign: boolean; meId: string };
const OpenPicker = createContext<PickerContext>({ open: () => {}, canReassign: false, meId: '' });

type AssignPickerProps = {
  users: ScheduleUser[];
  meId: string;
  // Whether the signed-in user may reassign any walk (lib/roles.ts). If not,
  // they can only take an unassigned walk themselves, or join an assigned
  // walk as its second walker; the dialog only offers that. The server
  // checks this too.
  canReassign: boolean;
  text: PickerText;
  children: ReactNode;
};

// Wraps the calendar: provides the one dialog that every WalkSlot opens
export function AssignPicker({ users, meId, canReassign, text, children }: AssignPickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const open = useCallback((newSlot: Slot) => setSlot(newSlot), []);
  const close = useCallback(() => dialog.current?.close(), []);

  // Show the dialog once it has the chosen slot's content
  useEffect(() => {
    if (slot && !dialog.current?.open) dialog.current?.showModal();
  }, [slot]);

  return (
    <OpenPicker value={{ open, canReassign, meId }}>
      {children}

      <dialog
        ref={dialog}
        aria-labelledby="assign-title"
        onClose={() => setSlot(null)}
        // Don't close (Escape) while saving
        onCancel={(event) => isSaving && event.preventDefault()}
        // A click on the dimmed backdrop lands on the <dialog> itself: close
        onClick={(event) => event.target === event.currentTarget && !isSaving && close()}
        className="m-auto w-full max-w-sm rounded-xl bg-white text-gray-900 shadow-xl outline-1 outline-gray-200 backdrop:bg-black/40 dark:bg-gray-800 dark:text-white dark:outline-white/10"
      >
        {slot && (
          // key: a fresh form, with this slot's values, every time one opens
          <AssignForm
            key={`${slot.date}|${slot.walkTimeId}`}
            slot={slot}
            users={users}
            meId={meId}
            canReassign={canReassign}
            text={text}
            onSavingChange={setIsSaving}
            onDone={close}
          />
        )}
      </dialog>
    </OpenPicker>
  );
}

type AssignFormProps = {
  slot: Slot;
  users: ScheduleUser[];
  meId: string;
  canReassign: boolean;
  text: PickerText;
  onSavingChange: (saving: boolean) => void;
  onDone: () => void;
};

function AssignForm({ slot, users, meId, canReassign, text, onSavingChange, onDone }: AssignFormProps) {
  const noteId = useId();
  // Without a role you either take an open walk, or join an assigned one as
  // its second walker (the first walker and the note then stay as they are)
  const joining = !canReassign && slot.assigneeId !== null;
  const [userId, setUserId] = useState(canReassign || joining ? slot.assigneeId : meId);
  const [secondId, setSecondId] = useState(canReassign ? slot.secondId : joining ? meId : null);
  const [note, setNote] = useState(slot.note ?? '');
  const [failed, setFailed] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const firstOptions = canReassign ? users : users.filter((user) => user.id === (joining ? slot.assigneeId : meId));
  const secondOptions = canReassign ? users.filter((user) => user.id !== userId) : users.filter((user) => user.id === meId);
  // A second walker walks along with a first one
  const showSecond = canReassign ? userId !== null : joining;

  // A note belongs to an assignment: none without someone assigned
  const hasNote = userId !== null;
  const canEditNote = hasNote && !joining;

  function pickFirst(id: string | null) {
    setUserId(id);
    if (id === null || id === secondId) setSecondId(null);
  }

  function save() {
    setFailed(null);
    onSavingChange(true);
    startTransition(async () => {
      // The note is sent as plain data; the server cleans, checks and stores it
      const result = await assignWalk({
        date: slot.date,
        walkTimeId: slot.walkTimeId,
        userId,
        secondUserId: userId ? secondId : null,
        note: hasNote ? note : '',
      });
      onSavingChange(false);
      // On success the schedule re-renders with the change (see the action)
      if (result.ok) onDone();
      else
        setFailed(
          result.reason === 'taken'
            ? text.slotTaken
            : result.reason === 'unavailable'
              ? text.walkerUnavailable
              : text.saveFailed,
        );
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex flex-col gap-4 p-5"
    >
      <div>
        <h2 id="assign-title" className="text-lg font-bold">
          {slot.dayLabel} · {slot.time}
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">{text.pickTitle}</p>
      </div>

      <UserCombobox
        users={firstOptions}
        value={userId}
        unavailableIds={slot.unavailableIds}
        usuallyUnavailableIds={slot.usuallyUnavailableIds}
        onChange={pickFirst}
        disabled={isPending || joining}
        text={{ label: text.walker, search: text.search, noMatches: text.noMatches, unassigned: text.unassigned, cantWalk: text.cantWalk, usuallyCantWalk: text.usuallyCantWalk }}
      />

      {showSecond && (
        <UserCombobox
          users={secondOptions}
          value={secondId}
          unavailableIds={slot.unavailableIds}
          usuallyUnavailableIds={slot.usuallyUnavailableIds}
          onChange={setSecondId}
          disabled={isPending}
          text={{
            label: text.secondWalker,
            search: text.search,
            noMatches: text.noMatches,
            unassigned: text.noSecondWalker,
            cantWalk: text.cantWalk,
            usuallyCantWalk: text.usuallyCantWalk,
          }}
        />
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={noteId} className="text-sm font-medium">
          {text.note}
        </label>
        <textarea
          id={noteId}
          name="note"
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          value={hasNote ? note : ''}
          onChange={(event) => setNote(event.target.value)}
          disabled={!canEditNote || isPending}
          placeholder={hasNote ? text.notePlaceholder : text.noteNeedsWalker}
          className="block w-full resize-y rounded-md bg-white px-2 py-1.5 text-sm text-gray-900 outline-1 outline-gray-300 placeholder:text-gray-400 focus:outline-2 focus:outline-indigo-500 disabled:opacity-60 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:placeholder:text-gray-500"
        />
        {canEditNote && (
          <p className="self-end text-xs text-gray-500 tabular-nums dark:text-gray-400">
            {note.length}/{NOTE_MAX_LENGTH}
          </p>
        )}
      </div>

      {failed && (
        <p className="text-sm text-red-500" role="alert">
          {failed}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          disabled={isPending}
          className="rounded-md px-3 py-1.5 text-sm/6 font-semibold outline-1 outline-gray-300 hover:bg-gray-100 dark:outline-white/10 dark:hover:bg-white/5"
        >
          {text.cancel}
        </button>
        <button type="submit" disabled={isPending} className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm/6 font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400">
          {isPending ? text.saving : text.save}
        </button>
      </div>
    </form>
  );
}

// A walk block that opens the dialog for its slot when clicked. Someone who
// can't reassign walks only gets a button where they can take the walk or
// join it as second walker, and only if they haven't said they can't walk on
// that date (weekly unavailability doesn't stop them).
export function WalkSlot({ slot, className, children }: { slot: Slot; className: string; children: ReactNode }) {
  const { open, canReassign, meId } = useContext(OpenPicker);
  const canJoin = slot.assigneeId === null || (slot.assigneeId !== meId && slot.secondId === null);
  if (!canReassign && (!canJoin || slot.unavailableIds.includes(meId))) {
    return <div className={className}>{children}</div>;
  }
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
