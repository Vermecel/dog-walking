'use client';

import { useId, useState, useTransition, type ReactNode } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { card, mutedText } from '@/app/ui/styles';
import { addDays, parseDate, toISODate } from '@/lib/calendar';
import {
  addExceptionAction,
  addUnavailableDateAction,
  addWeeklyUnavailabilityAction,
  addWeeklyWalksAction,
  removeExceptionAction,
  removeUnavailableDateAction,
  removeWeeklyUnavailabilityAction,
  removeWeeklyWalkAction,
  type AvailabilityResult,
} from './availability-actions';

type Text = Dictionary['availability'];
type Errors = Dictionary['errors'];

// Labels ("Tuesday · 09:00", "Friday 25 December · 20:00") are made on the
// server, in the page's language
export type AvailabilityProps = {
  userId: string;
  today: string; // "2026-12-19"
  walkTimes: { id: number; time: string }[];
  weekdayNames: string[]; // Monday first
  weeklyWalks: { weekday: number; walkTimeId: number; label: string }[];
  weeklyUnavailable: { id: number; weekday: number; label: string; exceptions: { date: string; label: string }[] }[];
  unavailableDates: { date: string; walkTimeId: number; label: string }[];
  // What the signed-in user may do here (lib/roles.ts)
  can: { weekly: boolean; add: boolean; remove: boolean };
  text: Text;
  errors: Errors;
};

const smallButton =
  'rounded-md px-2.5 py-1 text-sm font-semibold outline-1 outline-gray-300 hover:bg-gray-100 disabled:opacity-50 dark:outline-white/10 dark:hover:bg-white/5';
const addButton =
  'rounded-md bg-indigo-600 px-3 py-1.5 text-sm/6 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400';
const field =
  'rounded-md bg-white px-2 py-1.5 text-sm text-gray-900 outline-1 outline-gray-300 focus:outline-2 focus:outline-indigo-500 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:[color-scheme:dark]';
const listItem =
  'flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-sm outline-1 outline-gray-200 dark:outline-white/10';

// Weekly walks, weekly unavailability (with exceptions) and unavailable dates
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

      {/* 2. Can't walk every week, with exceptions */}
      <Card id="unavailable-weekly" title={text.unavailableWeeklyTitle} intro={text.unavailableWeeklyIntro} {...props}>
        {(run, isPending) => (
          <>
            <ItemList empty={text.none}>
              {props.weeklyUnavailable.map((rule) => (
                <li key={rule.id} className={`${listItem} flex-col items-stretch`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{rule.label}</span>
                    {can.remove && (
                      <RemoveButton
                        label={rule.label}
                        text={text}
                        disabled={isPending}
                        onClick={() => run(() => removeWeeklyUnavailabilityAction({ userId, ruleId: rule.id }))}
                      />
                    )}
                  </div>
                  {(rule.exceptions.length > 0 || can.remove) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`${mutedText} text-xs`}>{text.except}</span>
                      {rule.exceptions.length === 0 && <span className={`${mutedText} text-xs`}>–</span>}
                      {rule.exceptions.map((exception) => (
                        <span
                          key={exception.date}
                          className="flex items-center gap-1 rounded-full bg-emerald-50 py-0.5 pr-1 pl-2.5 text-xs text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100"
                        >
                          {exception.label}
                          {can.remove && (
                            <button
                              type="button"
                              disabled={isPending}
                              aria-label={text.removeItem.replace('{item}', exception.label)}
                              onClick={() => run(() => removeExceptionAction({ userId, ruleId: rule.id, date: exception.date }))}
                              className="flex size-5 items-center justify-center rounded-full hover:bg-emerald-200/60 disabled:opacity-50 dark:hover:bg-white/10"
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                      {can.remove && (
                        <ExceptionAdder
                          weekday={rule.weekday}
                          today={today}
                          text={text}
                          disabled={isPending}
                          onAdd={(date) => run(() => addExceptionAction({ userId, ruleId: rule.id, date }))}
                        />
                      )}
                    </div>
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

      {/* 3. Can't walk on a date */}
      <Card id="unavailable-dates" title={text.unavailableDatesTitle} intro={text.unavailableDatesIntro} {...props}>
        {(run, isPending) => (
          <>
            <ItemList empty={text.none}>
              {props.unavailableDates.map((item) => (
                <li key={`${item.date}|${item.walkTimeId}`} className={listItem}>
                  <span>{item.label}</span>
                  {can.remove && (
                    <RemoveButton
                      label={item.label}
                      text={text}
                      disabled={isPending}
                      onClick={() => run(() => removeUnavailableDateAction({ userId, date: item.date, walkTimeId: item.walkTimeId }))}
                    />
                  )}
                </li>
              ))}
            </ItemList>
            {can.add && (
              <SlotAdder
                mode="date"
                walkTimes={walkTimes}
                weekdayNames={weekdayNames}
                today={today}
                text={text}
                disabled={isPending}
                onAdd={(_weekday, date, walkTimeIds) => run(() => addUnavailableDateAction({ userId, date, walkTimeIds }))}
              />
            )}
          </>
        )}
      </Card>
    </>
  );
}

type Run = (action: () => Promise<AvailabilityResult>) => void;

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

  const run: Run = (action) => {
    setStatus(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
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
      className="flex flex-wrap items-end gap-3 border-t border-gray-200 pt-4 dark:border-white/10"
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

      <button type="submit" disabled={!ready || disabled} className={addButton}>
        {text.add}
      </button>
    </form>
  );
}

// A date picker that only offers this rule's day of the week, from today on
function ExceptionAdder({ weekday, today, text, disabled, onAdd }: { weekday: number; today: string; text: Text; disabled: boolean; onAdd: (date: string) => void }) {
  const [date, setDate] = useState('');
  // The first such day from today on; step="7" then allows only that weekday
  const start = parseDate(today)!;
  const first = toISODate(addDays(start, (weekday - (((start.getUTCDay() + 6) % 7) + 1) + 7) % 7));

  return (
    <span className="flex items-center gap-1.5">
      <input
        type="date"
        min={first}
        step={7}
        value={date}
        onChange={(event) => setDate(event.target.value)}
        aria-label={text.exceptionDate}
        className={`${field} py-0.5 text-xs`}
      />
      <button
        type="button"
        disabled={!date || disabled}
        onClick={() => {
          onAdd(date);
          setDate('');
        }}
        className={`${smallButton} py-0.5 text-xs`}
      >
        {text.addException}
      </button>
    </span>
  );
}
