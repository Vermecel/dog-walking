import type { InputHTMLAttributes, ReactNode } from 'react';
import { buttonPrimary, heading, screen } from './styles';

type AuthFormProps = {
  action: (formData: FormData) => void;
  title: string;
  error?: string;
  isPending: boolean;
  submitLabel: ReactNode;
  children: ReactNode;
};

// Page layout shared by the sign-in and sign-up forms
export function AuthForm({ action, title, error, isPending, submitLabel, children }: AuthFormProps) {
  return (
    <form action={action} className={screen}>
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
      <label htmlFor={id} className="block text-sm font-medium text-gray-100">
        {label}
      </label>
      <input
        id={id}
        name={name}
        className="block w-full rounded-md bg-white/5 px-2 py-1.5 text-white outline-1 outline-white/10 placeholder:text-gray-500 focus:outline-indigo-500"
        {...inputProps}
      />
    </div>
  );
}
