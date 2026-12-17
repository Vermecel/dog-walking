import type { InputHTMLAttributes, ReactNode } from 'react';
import { screen } from './styles';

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
    <form action={action} className={`${screen} gap-5`}>
      <div className="w-sm">
        <h1 className="mt-10 text-center text-2xl/9 font-bold text-white">{title}</h1>
      </div>

      {children}

      {error && <div className="rounded-md px-3 py-2 text-sm text-red-500">{error}</div>}

      <button
        type="submit"
        disabled={isPending}
        className="flex w-sm justify-center rounded-md bg-indigo-500 px-3 py-1.5 text-sm/6 font-semibold text-white hover:bg-indigo-400"
      >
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
