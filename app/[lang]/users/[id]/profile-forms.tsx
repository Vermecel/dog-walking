'use client';

import { startTransition, useActionState, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { errorText } from '@/app/ui/auth-form';
import { card, input, label, radioPanel, smallButton, smallDangerButton, smallPrimaryButton } from '@/app/ui/styles';
import { userSwatchStyles } from '@/app/ui/user-color-styles';
import type { Locale } from '@/lib/i18n';
import { cleanName, NAME_MAX_LENGTH } from '@/lib/names';
import { cleanPhone, PHONE_INPUT_MAX_LENGTH } from '@/lib/phone';
import { userColors, type UserColor } from '@/lib/user-color-palette';
import { availabilityLevels, type AvailabilityLevel } from '@/lib/availability-levels';
import { roleChoices, roleKey, type Role } from '@/lib/roles';
import {
  archiveWalkerAction,
  changeAvailabilityLevel,
  changePassword,
  changeRole,
  changeWantsSecondWalker,
  restoreWalkerAction,
  updateProfile,
  type ProfileFormState,
} from './actions';

type Text = Dictionary['profile'];
type Errors = Dictionary['errors'];

// The forms below that keep their inputs controlled submit by hand rather
// than through <form action>: React resets a form after its action runs,
// which would leave the inputs out of step with their state
function submitWithoutReset(formAction: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };
}

// A form value that starts as the stored one, and goes back to the stored one
// whenever that changes (after a save, the page brings the new value)
function useStoredValue<T>(stored: T) {
  const [value, setValue] = useState(stored);
  const [saved, setSaved] = useState(stored);
  if (saved !== stored) {
    setSaved(stored);
    setValue(stored);
  }
  return [value, setValue] as const;
}

type ProfileFormProps = {
  locale: Locale;
  ownerId: string; // whose profile this is (their own colour isn't 'taken')
  walkerId?: string; // set when editing a walker who hasn't signed up yet
  name: string;
  phone: string; // stored form; empty if they have none yet
  color: UserColor;
  colorOwners: Partial<Record<UserColor, { id: string; name: string }>>;
  text: Text;
  colorNames: Dictionary['colors'];
  errors: Errors;
};

// Name, phone number and colour. The inputs are controlled so a refused save
// (say, a colour someone just took) keeps what was typed.
export function ProfileForm({ locale, ownerId, walkerId, name, phone, color, colorOwners, text, colorNames, errors }: ProfileFormProps) {
  const [state, formAction, isPending] = useActionState(updateProfile, null);
  const [nameValue, setNameValue] = useState(name);
  const [phoneValue, setPhoneValue] = useState(phone);
  const [colorValue, setColorValue] = useState<UserColor>(color);
  const isUnchanged =
    cleanName(nameValue) === name && (cleanPhone(phoneValue) ?? phoneValue) === phone && colorValue === color;

  // Once a save comes back from the server, show the stored values (the name
  // as cleaned up by the server, e.g. without double spaces)
  const [saved, setSaved] = useState({ name, phone, color });
  if (saved.name !== name || saved.phone !== phone || saved.color !== color) {
    setSaved({ name, phone, color });
    setNameValue(name);
    setPhoneValue(phone);
    setColorValue(color);
  }

  return (
    <FormCard
      id="edit"
      title={walkerId ? text.editWalkerTitle : text.editTitle}
      onSubmit={submitWithoutReset(formAction)}
      state={state}
      success={text.saved}
      error={errorText(errors, locale, state, 'profile_update_failed')}
      submit={
        <button type="submit" disabled={isPending || isUnchanged} className={smallPrimaryButton}>
          {isPending ? text.saving : text.save}
        </button>
      }
    >
      {/* Which walker to edit; without it, the action edits the signed-in user */}
      {walkerId && <input type="hidden" name="walkerId" value={walkerId} />}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="name" className={label}>
          {text.name}
        </label>
        <input
          id="name"
          name="name"
          required
          maxLength={NAME_MAX_LENGTH}
          autoComplete="name"
          value={nameValue}
          onChange={(event) => setNameValue(event.target.value)}
          className={input}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="phone" className={label}>
          {text.phone}
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          required
          maxLength={PHONE_INPUT_MAX_LENGTH}
          autoComplete="tel"
          placeholder={text.phonePlaceholder}
          value={phoneValue}
          onChange={(event) => setPhoneValue(event.target.value)}
          className={input}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${label} mb-2`}>{text.color}</legend>
        <div className="flex flex-wrap gap-3">
          {userColors.map((option) => {
            const owner = colorOwners[option];
            const takenByOther = owner !== undefined && owner.id !== ownerId;
            const description = takenByOther
              ? `${colorNames[option]} · ${text.takenBy.replace('{name}', owner.name)}`
              : colorNames[option];
            return (
              <label
                key={option}
                title={description}
                className="rounded-full p-0.5 outline-offset-2 has-checked:outline-2 has-checked:outline-gray-900 has-focus-visible:outline-2 has-focus-visible:outline-indigo-500 has-disabled:cursor-not-allowed has-disabled:opacity-25 has-enabled:cursor-pointer dark:has-checked:outline-white"
              >
                <input
                  type="radio"
                  name="color"
                  value={option}
                  checked={colorValue === option}
                  onChange={() => setColorValue(option)}
                  disabled={takenByOther}
                  aria-label={description}
                  className="sr-only"
                />
                <span aria-hidden className={`block size-7 rounded-full ${userSwatchStyles[option]}`} />
              </label>
            );
          })}
        </div>
      </fieldset>
    </FormCard>
  );
}

type RoleFormProps = { locale: Locale; userId: string; role: Role; text: Text; roleNames: Dictionary['roles']; errors: Errors };

// Admins: change someone else's role. A radio list with what each role may do.
export function RoleForm({ locale, userId, role, text, roleNames, errors }: RoleFormProps) {
  const [state, formAction, isPending] = useActionState(changeRole, null);
  const [value, setValue] = useStoredValue<Role>(role);

  return (
    <FormCard
      id="role"
      title={text.roleTitle}
      onSubmit={submitWithoutReset(formAction)}
      state={state}
      success={text.saved}
      error={errorText(errors, locale, state, 'role_change_failed')}
      submit={
        <button type="submit" disabled={isPending || value === role} className={smallPrimaryButton}>
          {isPending ? text.saving : text.save}
        </button>
      }
    >
      <input type="hidden" name="userId" value={userId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{text.roleTitle}</legend>
        {roleChoices.map((choice) => (
          <label key={roleKey(choice)} className={radioPanel}>
            <input
              type="radio"
              name="role"
              value={choice ?? ''}
              checked={value === choice}
              onChange={() => setValue(choice)}
              className="mt-0.5 accent-indigo-600"
            />
            <span className="flex flex-col text-sm">
              <span className="font-semibold">{roleNames[roleKey(choice)]}</span>
              <span className="text-gray-500 dark:text-gray-400">{text.roleDescriptions[roleKey(choice)]}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </FormCard>
  );
}

type AvailabilityLevelFormProps = {
  locale: Locale;
  userId: string;
  level: AvailabilityLevel | null; // null: not set yet
  text: Text;
  errors: Errors;
};

// Admins: how available someone is, 0 to 4 (lib/availability-levels.ts)
export function AvailabilityLevelForm({ locale, userId, level, text, errors }: AvailabilityLevelFormProps) {
  const [state, formAction, isPending] = useActionState(changeAvailabilityLevel, null);
  const [value, setValue] = useStoredValue(level);

  return (
    <FormCard
      id="availability-level"
      title={text.availabilityLevelTitle}
      onSubmit={submitWithoutReset(formAction)}
      state={state}
      success={text.saved}
      error={errorText(errors, locale, state, 'availability_level_failed')}
      submit={
        <button type="submit" disabled={isPending || value === null || value === level} className={smallPrimaryButton}>
          {isPending ? text.saving : text.save}
        </button>
      }
    >
      <p className="text-sm text-gray-500 dark:text-gray-400">{text.availabilityLevelNote}</p>
      <input type="hidden" name="userId" value={userId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{text.availabilityLevelTitle}</legend>
        {[...availabilityLevels].reverse().map((choice) => (
          <label key={choice} className={`${radioPanel} items-center text-sm`}>
            <input
              type="radio"
              name="level"
              value={choice}
              checked={value === choice}
              onChange={() => setValue(choice)}
              className="accent-indigo-600"
            />
            <span className="w-3 font-semibold tabular-nums">{choice}</span>
            <span>{text.availabilityLevels[choice]}</span>
          </label>
        ))}
      </fieldset>
    </FormCard>
  );
}

type WantsSecondWalkerFormProps = {
  locale: Locale;
  userId: string;
  wants: boolean;
  text: Text;
  errors: Errors;
};

// Whether someone needs or would like a second walker on their walks (for
// yourself, or anyone if you have a role; see lib/roles.ts)
export function WantsSecondWalkerForm({ locale, userId, wants, text, errors }: WantsSecondWalkerFormProps) {
  const [state, formAction, isPending] = useActionState(changeWantsSecondWalker, null);
  const [value, setValue] = useStoredValue(wants);

  return (
    <FormCard
      id="second-walker"
      title={text.secondWalkerTitle}
      onSubmit={submitWithoutReset(formAction)}
      state={state}
      success={text.saved}
      error={errorText(errors, locale, state, 'second_walker_failed')}
      submit={
        <button type="submit" disabled={isPending || value === wants} className={smallPrimaryButton}>
          {isPending ? text.saving : text.save}
        </button>
      }
    >
      <input type="hidden" name="userId" value={userId} />
      <label className={`${radioPanel} items-center text-sm`}>
        <input
          type="checkbox"
          name="wants"
          checked={value}
          onChange={(event) => setValue(event.target.checked)}
          className="accent-indigo-600"
        />
        <span>{text.secondWalkerOption}</span>
      </label>
      <p className="text-sm text-gray-500 dark:text-gray-400">{text.secondWalkerNote}</p>
    </FormCard>
  );
}

type WalkerFormProps = { locale: Locale; walkerId: string; name: string; text: Text; errors: Errors };

// Archives a walker who hasn't signed up, with a second click to confirm (a
// button rather than a browser confirm() pop-up, which can't be styled)
export function ArchiveWalkerForm({ locale, walkerId, name, text, errors }: WalkerFormProps) {
  const [state, formAction, isPending] = useActionState(archiveWalkerAction, null);
  const [isConfirming, setIsConfirming] = useState(false);

  return (
    <FormCard
      id="archive"
      title={text.archiveTitle}
      action={formAction}
      state={state}
      success=""
      error={errorText(errors, locale, state, 'walker_archive_failed')}
      submit={
        isConfirming ? (
          <>
            <button type="button" onClick={() => setIsConfirming(false)} className={smallButton}>
              {text.cancel}
            </button>
            <button type="submit" disabled={isPending} className={smallDangerButton}>
              {isPending ? text.archiving : text.archiveConfirm}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setIsConfirming(true)} className={smallDangerButton}>
            {text.archive}
          </button>
        )
      }
    >
      <input type="hidden" name="walkerId" value={walkerId} />
      <input type="hidden" name="lang" value={locale} />
      <p className="text-sm">{text.archiveExplanation.replace('{name}', name)}</p>
    </FormCard>
  );
}

// Brings back an archived walker
export function RestoreWalkerForm({ locale, walkerId, name, text, errors }: WalkerFormProps) {
  const [state, formAction, isPending] = useActionState(restoreWalkerAction, null);

  return (
    <FormCard
      id="restore"
      title={text.restoreTitle}
      action={formAction}
      state={state}
      success=""
      error={errorText(errors, locale, state, 'walker_restore_failed')}
      submit={
        <button type="submit" disabled={isPending} className={smallPrimaryButton}>
          {isPending ? text.restoring : text.restore}
        </button>
      }
    >
      <input type="hidden" name="walkerId" value={walkerId} />
      <p className="text-sm">{text.restoreExplanation.replace('{name}', name)}</p>
    </FormCard>
  );
}

type PasswordFormProps = { locale: Locale; text: Text; errors: Errors };

// Current password, then the new one twice. The browser empties the fields
// after each attempt, which is what you want for passwords.
export function PasswordForm({ locale, text, errors }: PasswordFormProps) {
  const [state, formAction, isPending] = useActionState(changePassword, null);

  return (
    <FormCard
      id="password"
      title={text.passwordTitle}
      action={formAction}
      state={state}
      success={text.passwordChanged}
      error={errorText(errors, locale, state, 'password_change_failed')}
      submit={
        <button type="submit" disabled={isPending} className={smallPrimaryButton}>
          {isPending ? text.changingPassword : text.changePassword}
        </button>
      }
    >
      <PasswordField id="currentPassword" label={text.currentPassword} autoComplete="current-password" />
      <PasswordField id="newPassword" label={text.newPassword} autoComplete="new-password" minLength={8} />
      <PasswordField id="confirmPassword" label={text.confirmPassword} autoComplete="new-password" minLength={8} />
    </FormCard>
  );
}

function PasswordField({ id, label: text, ...props }: { id: string; label: string; autoComplete: string; minLength?: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <input id={id} name={id} type="password" required maxLength={128} className={input} {...props} />
    </div>
  );
}

// A form either runs an action (and is reset afterwards) or handles its own submit
type FormCardProps = (
  | { action: (formData: FormData) => void; onSubmit?: never }
  | { onSubmit: (event: FormEvent<HTMLFormElement>) => void; action?: never }
) & {
  id: string;
  title: string;
  state: ProfileFormState;
  success: string;
  error?: string;
  submit: ReactNode;
  children: ReactNode;
};

// A titled section holding a form, its message and its submit button
function FormCard({ id, title, action, onSubmit, state, success, error, submit, children }: FormCardProps) {
  // Links like /users/…#edit: the page streams in after the browser looked
  // for the anchor, so jump to it once the form is actually there
  useEffect(() => {
    if (window.location.hash === `#${id}`) document.getElementById(id)?.scrollIntoView();
  }, [id]);

  return (
    <section className={card} aria-labelledby={id}>
      <h2 id={id} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      <form action={action} onSubmit={onSubmit} className="flex flex-col gap-4">
        {children}
        <div className="flex items-center justify-end gap-3">
          <p role="status" className="text-sm">
            {error ? (
              <span className="text-red-500">{error}</span>
            ) : (
              state && 'ok' in state && <span className="text-emerald-600 dark:text-emerald-400">{success}</span>
            )}
          </p>
          {submit}
        </div>
      </form>
    </section>
  );
}
