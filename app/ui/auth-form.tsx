import type { InputHTMLAttributes, ReactNode } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import type { Locale } from '@/lib/i18n';
import {
  buttonPrimary,
  heading,
  input as inputStyle,
  label as labelStyle,
  screen,
} from './styles';

// What the sign-in and sign-up actions return when they fail. `code` names an
// entry in the dictionaries' "errors" section; `message` is Neon Auth's own
// (English) text, kept for errors the dictionaries don't cover.
export type AuthFormState = { error: { code: string; message?: string } } | null;

type ErrorCode = keyof Dictionary['errors'];

// The error to show, in the page's language (auth and profile forms)
export function errorText(
  errors: Dictionary['errors'],
  locale: Locale,
  state: { error?: { code: string; message?: string } } | null,
  fallback: ErrorCode,
): string | undefined {
  if (!state?.error) return undefined;
  const { code, message } = state.error;
  if (code in errors) return errors[code as ErrorCode];
  // Unknown error: Neon Auth's message is English, so only show it on English pages
  return (locale === 'en' && message) || errors[fallback];
}

type AuthFormProps = {
  action: (formData: FormData) => void;
  locale: Locale;
  title: string;
  error?: string;
  isPending: boolean;
  submitLabel: ReactNode;
  children: ReactNode;
};

// Page layout shared by the sign-in and sign-up forms
export function AuthForm({ action, locale, title, error, isPending, submitLabel, children }: AuthFormProps) {
  return (
    <form action={action} className={screen}>
      {/* Tells the action which language to redirect to */}
      <input type="hidden" name="lang" value={locale} />

      <h1 className={heading}>{title}</h1>

      {children}

      {error && <div className="rounded-md px-3 py-2 text-sm text-red-500">{error}</div>}

      <button type="submit" disabled={isPending} className={buttonPrimary}>
        {submitLabel}
      </button>
    </form>
  );
}

type FieldProps = { id: string; label: string } & InputHTMLAttributes<HTMLInputElement>;

// Labelled input; `name` defaults to `id`
export function Field({ id, label, name = id, ...inputProps }: FieldProps) {
  return (
    <div className="flex w-sm flex-col gap-1.5">
      <label htmlFor={id} className={labelStyle}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        className={inputStyle}
        {...inputProps}
      />
    </div>
  );
}
