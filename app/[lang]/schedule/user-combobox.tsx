'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { unassignedSwatchStyle, userSwatchStyles } from '@/app/ui/user-color-styles';
import type { ScheduleUser } from '@/lib/users';

type ComboboxText = { label: string; search: string; noMatches: string; unassigned: string; cantWalk: string; usuallyCantWalk: string };

type UserComboboxProps = {
  users: ScheduleUser[];
  value: string | null; // selected user id; null = unassigned
  unavailableIds?: string[]; // shown, but can't be picked
  usuallyUnavailableIds?: string[]; // shown with a warning, but can be picked
  onChange: (userId: string | null) => void;
  text: ComboboxText;
  disabled?: boolean;
};

type Option = { id: string | null; name: string; swatch: string; unavailable: boolean; usuallyUnavailable: boolean };

// Lowercase, without accents, so "elo" finds "Éloïse"
const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// A text box that filters the list of users as you type (WAI-ARIA combobox
// pattern). "Unassigned" is always an option. People who can't walk then are
// listed, greyed out, but can't be picked. Keyboard: ↓/↑ move, Enter picks,
// Escape closes the list (a second Escape closes the dialog).
export function UserCombobox({
  users,
  value,
  unavailableIds = [],
  usuallyUnavailableIds = [],
  onChange,
  text,
  disabled = false,
}: UserComboboxProps) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  // Nobody first, then everyone in the given order (most available first;
  // lib/users.ts), except that whoever usually can't walk then comes after
  // the rest, and whoever can't walk on this date last
  const people: Option[] = users.map((user) => {
    const unavailable = unavailableIds.includes(user.id);
    return {
      id: user.id,
      name: user.name,
      swatch: userSwatchStyles[user.color],
      unavailable,
      usuallyUnavailable: !unavailable && usuallyUnavailableIds.includes(user.id),
    };
  });
  const options: Option[] = [
    { id: null, name: text.unassigned, swatch: unassignedSwatchStyle, unavailable: false, usuallyUnavailable: false },
    ...people.filter((person) => !person.unavailable && !person.usuallyUnavailable),
    ...people.filter((person) => person.usuallyUnavailable),
    ...people.filter((person) => person.unavailable),
  ];
  const matches = options.filter((option) => normalize(option.name).includes(normalize(query.trim())));
  const selected = options.find((option) => option.id === value) ?? options[0];
  const optionId = (index: number) => `${id}-option-${index}`;

  function open() {
    setQuery('');
    // Start on the current choice, so Enter right away keeps it
    setActiveIndex(Math.max(0, options.indexOf(selected)));
    setIsOpen(true);
  }

  function pick(option: Option) {
    if (option.unavailable) return;
    onChange(option.id);
    setIsOpen(false);
    setQuery('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) return open();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) => (index + step + matches.length) % Math.max(matches.length, 1));
    } else if (event.key === 'Enter' && isOpen) {
      event.preventDefault(); // don't submit the form
      if (matches[activeIndex]) pick(matches[activeIndex]);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault(); // close only the list, not the dialog
      event.stopPropagation();
      setIsOpen(false);
      setQuery('');
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-input`} className="text-sm font-medium">
        {text.label}
      </label>

      <div className="relative">
        <span
          className={`pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 rounded-full ${selected.swatch}`}
          aria-hidden="true"
        />
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          aria-activedescendant={isOpen && matches[activeIndex] ? optionId(activeIndex) : undefined}
          autoComplete="off"
          disabled={disabled}
          // Closed: shows the current choice. Open: what's being typed.
          value={isOpen ? query : selected.name}
          placeholder={text.search}
          // Opens on click, typing or ↓, not on focus: the dialog focuses this
          // box when it opens, and the list shouldn't cover the form then
          onClick={() => !isOpen && open()}
          onBlur={() => setIsOpen(false)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onKeyDown={onKeyDown}
          className={`block w-full rounded-md bg-white py-1.5 pr-8 pl-9 text-gray-900 outline-1 outline-gray-300 placeholder:text-gray-400 focus:outline-2 focus:outline-indigo-500 disabled:opacity-60 dark:bg-white/5 dark:text-white dark:outline-white/10 dark:placeholder:text-gray-500 ${
            !isOpen && selected.id === null ? 'italic' : ''
          }`}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-gray-400" aria-hidden="true">
          ▾
        </span>

        {isOpen && (
          <ul
            id={`${id}-listbox`}
            role="listbox"
            aria-label={text.label}
            className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-md bg-white py-1 shadow-lg outline-1 outline-gray-200 dark:bg-gray-700 dark:outline-white/10"
          >
            {matches.length === 0 && <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">{text.noMatches}</li>}
            {matches.map((option, index) => (
              <li
                key={option.id ?? 'unassigned'}
                id={optionId(index)}
                role="option"
                aria-selected={option.id === value}
                aria-disabled={option.unavailable || undefined}
                // mousedown, not click: picks before the input loses focus
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(option);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex items-center gap-3 px-3 py-2 text-sm ${
                  option.unavailable ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
                } ${index === activeIndex ? 'bg-gray-100 dark:bg-white/10' : ''}`}
              >
                <span className={`size-3.5 shrink-0 rounded-full ${option.swatch}`} aria-hidden="true" />
                <span className={`flex-1 truncate ${option.id === null ? 'italic' : 'font-medium'}`}>{option.name}</span>
                {option.unavailable && <span className="text-xs">{text.cantWalk}</span>}
                {option.usuallyUnavailable && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">{text.usuallyCantWalk}</span>
                )}
                {option.id === value && <span aria-hidden="true">✓</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
