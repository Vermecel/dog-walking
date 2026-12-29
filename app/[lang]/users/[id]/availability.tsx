'use client';

import { useId, useState, useTransition, type ReactNode } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { card, mutedText, segment, segmentGroup, smallPrimaryButton } from '@/app/ui/styles';
import {
  addUnavailableDateAction,
  addUnavailablePeriodAction,
  addWeeklyUnavailabilityAction,
  addWeeklyWalksAction,
  removeUnavailablePeriodAction,
  removeWeeklyUnavailabilityAction,
  removeWeeklyWalkAction,
  type AvailabilityResult,
} from './availability-actions';

type Text = Dictionary['availability'];
type Errors = Dictionary['errors'];
type PeriodEnd = { date: string; walkTimeId: number };

// Labels ("Tuesday · 09:00", "Friday 25 December · 20:00") are made on the
// server, in the page's language
export type AvailabilityProps = {
  userId: string;
  today: string; // "2026-12-19"
  walkTimes: { id: number; time: string }[];
  weekdayNames: string[]; // Monday first
  weeklyWalks: { weekday: number; walkTimeId: number; label: string }[];
  weeklyUnavailable: { id: number; weekday: number; label: string }[];
  // Runs of walks they can't do: one walk, a day, or longer (a vacation)
  unavailablePeriods: { label: string; slots: (PeriodEnd & { label: string })[] }[];
  // What the signed-in user may do here (lib/roles.ts)
  can: { weekly: boolean; add: boolean; remove: boolean };
  text: Text;
  errors: Errors;
};

const smallButton =
  'rounded-md px-2.5 py-1 text-sm font-semibold outline-1 outline-gray-300 hover:bg-gray-100 disabled:opacity-50 dark:outline-white/10 dark:hover:bg-white/5';
const field =
  'rounded-md bg-white px-2 py-1.5 text-sm text-gray-900 outline-1 outline-gray-300 focus:outline-2 focus:outline-indigo-500 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:[color-scheme:dark]';
const listItem =
  'flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-sm outline-1 outline-gray-200 dark:outline-white/10';
const adderDivider = 'border-t border-gray-200 pt-4 dark:border-white/10';

// Weekly walks, weekly unavailability and unavailable dates
export function Availability(props: AvailabilityProps) {
  const { userId, today, walkTimes, weekdayNames, can, text } = props;

  return (
    <>
      {/* 1. Walks every week */}
      <Card id="weekly" title={text.weeklyTitle} intro={text.weeklyIntro} {...props}>
        {(run, isPending) => (
          <>
            <ItemList empty={text.noWeekly}>
              {props.weeklyWalks.map((walk) => (
                <li key={`${walk.weekday}|${walk.walkTimeId}`} className={listItem}>
                  <span>{walk.label}</span>
                  {can.weekly && (
                    <RemoveButton
                      label={walk.label}
                      text={text}
                      disabled={isPending}
                      onClick={() => run(() => removeWeeklyWalkAction({ userId, weekday: walk.weekday, walkTimeId: walk.walkTimeId }))}
                    />
                  )}
                </li>
              ))}
            </ItemList>
            {can.weekly && (
              <SlotAdder
                mode="weekday"
                walkTimes={walkTimes}
                weekdayNames={weekdayNames}
                today={today}
                text={text}
                disabled={isPending}
                onAdd={(weekday, _date, walkTimeIds) => run(() => addWeeklyWalksAction({ userId, weekday, walkTimeIds }))}
              />
            )}
          </>
        )}
      </Card>

      {/* 2. Usually can't walk (every week) */}
      <Card id="unavailable-weekly" title={text.unavailableWeeklyTitle} intro={text.unavailableWeeklyIntro} {...props}>
        {(run, isPending) => (
          <>
            <ItemList empty={text.none}>
              {props.weeklyUnavailable.map((rule) => (
                <li key={rule.id} className={listItem}>
                  <span>{rule.label}</span>
                  {can.remove && (
                    <RemoveButton
                      label={rule.label}
                      text={text}
                      disabled={isPending}
                      onClick={() => run(() => removeWeeklyUnavailabilityAction({ userId, ruleId: rule.id }))}
                    />
                  )}
                </li>
              ))}
            </ItemList>
            {can.add && (
              <SlotAdder
                mode="weekday"
                walkTimes={walkTimes}
                weekdayNames={weekdayNames}
                today={today}
                text={text}
                disabled={isPending}
                onAdd={(weekday, _date, walkTimeIds) => run(() => addWeeklyUnavailabilityAction({ userId, weekday, walkTimeIds }))}
              />
            )}
          </>
        )}
      </Card>

      {/* 3. Can't walk on a date, or for a longer period */}
      <Card id="unavailable-dates" title={text.unavailableDatesTitle} intro={text.unavailableDatesIntro} {...props}>
        {(run, isPending) => (
          <>
            <ItemList empty={text.none}>
              {props.unavailablePeriods.map(({ label, slots }) => {
                const remove = (label: string, first: PeriodEnd, last: PeriodEnd) =>
                  can.remove && (
                    <RemoveButton
                      label={label}
                      text={text}
                      disabled={isPending}
                      onClick={() => run(() => removeUnavailablePeriodAction({ userId, first: pickEnd(first), last: pickEnd(last) }))}
                    />
                  );
                return (
                  <li key={`${slots[0].date}|${slots[0].walkTimeId}`} className={listItem}>
                    <span>{label}</span>
                    {remove(label, slots[0], slots[slots.length - 1])}
                    {/* To take back part of it, e.g. when home a day early */}
                    {can.remove && slots.length > 1 && (
                      <details className="w-full">
                        <summary className={`${mutedText} w-fit cursor-pointer`}>{text.eachWalk}</summary>
                        <ul className="mt-2 flex flex-col gap-1.5">
                          {slots.map((slot) => (
                            <li key={`${slot.date}|${slot.walkTimeId}`} className="flex items-center justify-between gap-2">
                              <span>{slot.label}</span>
                              {remove(slot.label, slot, slot)}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                );
              })}
            </ItemList>
            {can.add && (
              <DateOrPeriodAdder
                walkTimes={walkTimes}
                weekdayNames={weekdayNames}
                today={today}
                text={text}
                disabled={isPending}
                onAddDate={(date, walkTimeIds) => run(() => addUnavailableDateAction({ userId, date, walkTimeIds }))}
                onAddPeriod={(first, last, onSaved) => run(() => addUnavailablePeriodAction({ userId, first, last }), onSaved)}
              />
            )}
          </>
        )}
      </Card>
    </>
  );
}

// Only what the action needs, without the label
const pickEnd = ({ date, walkTimeId }: PeriodEnd): PeriodEnd => ({ date, walkTimeId });

type Run = (action: () => Promise<AvailabilityResult>, onSaved?: () => void) => void;

type CardProps = AvailabilityProps & {
  id: string;
  title: string;
  intro: string;
  children: (run: Run, isPending: boolean) => ReactNode;
};

// A section with its own status line: "Saved." or what went wrong
function Card({ id, title, intro, text, errors, children }: CardProps) {
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);

  const run: Run = (action, onSaved) => {
    setStatus(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        onSaved?.();
        const released = result.released ?? 0;
        setStatus({
          ok: true,
          message:
            released === 0 ? text.saved : (released === 1 ? text.releasedOne : text.releasedMany).replace('{count}', String(released)),
        });
      } else {
        const known = (errors as Record<string, string>)[result.code];
        setStatus({
          ok: false,
          message: (known ?? errors.availability_failed).replace('{name}', result.name ?? '').replace('{time}', result.time ?? ''),
        });
      }
    });
  };

  return (
    <section className={card} aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      <p className={`${mutedText} mb-4 text-sm`}>{intro}</p>
      <div className="flex flex-col gap-4">
        {children(run, isPending)}
        {status && (
          <p role="status" className={`text-sm ${status.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
            {status.message}
          </p>
        )}
      </div>
    </section>
  );
}

function ItemList({ empty, children }: { empty: string; children: ReactNode[] }) {
  if (children.length === 0) return <p className={`${mutedText} text-sm`}>{empty}</p>;
  return <ul className="flex flex-col gap-2">{children}</ul>;
}

function RemoveButton({ label, text, disabled, onClick }: { label: string; text: Text; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={text.removeItem.replace('{item}', label)} className={smallButton}>
      {text.remove}
    </button>
  );
}

type SlotAdderProps = {
  mode: 'weekday' | 'date';
  walkTimes: { id: number; time: string }[];
  weekdayNames: string[];
  today: string;
  text: Text;
  disabled: boolean;
  onAdd: (weekday: number, date: string, walkTimeIds: number[]) => void;
};

// A day of the week (or a date) plus one or more walk times
function SlotAdder({ mode, walkTimes, weekdayNames, today, text, disabled, onAdd }: SlotAdderProps) {
  const id = useId();
  const [weekday, setWeekday] = useState(1);
  const [date, setDate] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const ready = picked.length > 0 && (mode === 'weekday' || date !== '');

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        onAdd(weekday, date, picked);
        setPicked([]);
      }}
      className={`flex flex-wrap items-end gap-3 ${mode === 'weekday' ? adderDivider : ''}`}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-day`} className="text-sm font-medium">
          {mode === 'weekday' ? text.weekday : text.date}
        </label>
        {mode === 'weekday' ? (
          <select id={`${id}-day`} value={weekday} onChange={(event) => setWeekday(Number(event.target.value))} className={field}>
            {weekdayNames.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        ) : (
          <input id={`${id}-day`} type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} className={field} />
        )}
      </div>

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">{text.times}</legend>
        <div className="flex flex-wrap gap-2">
          {walkTimes.map((walk) => (
            <label
              key={walk.id}
              className="cursor-pointer rounded-md px-2.5 py-1.5 text-sm tabular-nums outline-1 outline-gray-300 has-checked:bg-indigo-600 has-checked:text-white has-checked:outline-indigo-600 has-focus-visible:outline-2 has-focus-visible:outline-indigo-500 dark:outline-white/10 dark:has-checked:bg-indigo-500"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={picked.includes(walk.id)}
                onChange={(event) =>
                  setPicked(event.target.checked ? [...picked, walk.id] : picked.filter((pickedId) => pickedId !== walk.id))
                }
              />
              {walk.time}
            </label>
          ))}
        </div>
      </fieldset>

      <button type="submit" disabled={!ready || disabled} className={smallPrimaryButton}>
        {text.add}
      </button>
    </form>
  );
}

type DateOrPeriodAdderProps = Omit<SlotAdderProps, 'mode' | 'onAdd'> & {
  onAddDate: (date: string, walkTimeIds: number[]) => void;
  onAddPeriod: PeriodAdderProps['onAdd'];
};

// Some times on one day, or everything in a longer period
function DateOrPeriodAdder({ onAddDate, onAddPeriod, ...props }: DateOrPeriodAdderProps) {
  const { text, walkTimes, today, disabled } = props;
  const [longer, setLonger] = useState(false);

  return (
    <div className={`flex flex-col items-start gap-4 ${adderDivider}`}>
      <div role="group" aria-label={text.howLong} className={segmentGroup}>
        {[false, true].map((option) => (
          <button key={String(option)} type="button" aria-pressed={longer === option} onClick={() => setLonger(option)} className={segment(longer === option)}>
            {option ? text.longerPeriod : text.oneDay}
          </button>
        ))}
      </div>
      {longer ? (
        <PeriodAdder walkTimes={walkTimes} today={today} text={text} disabled={disabled} onAdd={onAddPeriod} />
      ) : (
        <SlotAdder {...props} mode="date" onAdd={(_weekday, date, walkTimeIds) => onAddDate(date, walkTimeIds)} />
      )}
    </div>
  );
}

type PeriodAdderProps = Pick<SlotAdderProps, 'walkTimes' | 'today' | 'text' | 'disabled'> & {
  onAdd: (first: PeriodEnd, last: PeriodEnd, onSaved: () => void) => void;
};

// The first and last walk of a period; whole days unless other times are picked
function PeriodAdder({ walkTimes, today, text, disabled, onAdd }: PeriodAdderProps) {
  const id = useId();
  const allDays = { firstDate: '', firstTime: walkTimes[0]?.id, lastDate: '', lastTime: walkTimes[walkTimes.length - 1]?.id };
  const [value, setValue] = useState(allDays);
  const { firstDate, firstTime, lastDate, lastTime } = value;

  const ends = [
    { key: 'first', dayLabel: text.firstDay, timeLabel: text.firstWalk, date: firstDate, time: firstTime, min: today },
    { key: 'last', dayLabel: text.lastDay, timeLabel: text.lastWalk, date: lastDate, time: lastTime, min: firstDate || today },
  ] as const;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        // Emptied once saved; if it's refused, what was filled in stays
        onAdd({ date: firstDate, walkTimeId: firstTime }, { date: lastDate, walkTimeId: lastTime }, () => setValue(allDays));
      }}
      className="flex flex-col items-start gap-3"
    >
      {ends.map((end) => (
        <div key={end.key} className="flex flex-wrap gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-${end.key}-day`} className="text-sm font-medium">
              {end.dayLabel}
            </label>
            <input
              id={`${id}-${end.key}-day`}
              type="date"
              required
              min={end.min}
              value={end.date}
              onChange={(event) => setValue({ ...value, [`${end.key}Date`]: event.target.value })}
              className={field}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-${end.key}-time`} className="text-sm font-medium">
              {end.timeLabel}
            </label>
            <select
              id={`${id}-${end.key}-time`}
              value={end.time}
              onChange={(event) => setValue({ ...value, [`${end.key}Time`]: Number(event.target.value) })}
              className={`${field} dark:*:bg-gray-800`}
            >
              {walkTimes.map((walk) => (
                <option key={walk.id} value={walk.id}>
                  {walk.time}
                </option>
              ))}
            </select>
          </div>
        </div>
      ))}
      <p className={`${mutedText} text-sm`}>{text.periodNote}</p>
      <button type="submit" disabled={!firstDate || !lastDate || disabled} className={smallPrimaryButton}>
        {text.add}
      </button>
    </form>
  );
}
