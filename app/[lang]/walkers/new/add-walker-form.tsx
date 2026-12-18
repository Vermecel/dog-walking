'use client';

import { useActionState } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { AuthForm, errorText, Field } from '@/app/ui/auth-form';
import type { Locale } from '@/lib/i18n';
import { NAME_MAX_LENGTH } from '@/lib/names';
import { PHONE_INPUT_MAX_LENGTH } from '@/lib/phone';
import { addWalker } from './actions';

type AddWalkerFormProps = {
  locale: Locale;
  text: Dictionary['walkers'];
  errors: Dictionary['errors'];
};

// Same layout as the sign-in and sign-up forms
export function AddWalkerForm({ locale, text, errors }: AddWalkerFormProps) {
  const [state, formAction, isPending] = useActionState(addWalker, null);

  return (
    <AuthForm
      action={formAction}
      locale={locale}
      title={text.title}
      error={errorText(errors, locale, state, 'walker_create_failed')}
      isPending={isPending}
      submitLabel={isPending ? text.submitting : text.submit}
    >
      <p className="w-sm text-sm text-gray-500 dark:text-gray-400">{text.intro}</p>
      <Field id="name" label={text.name} type="text" required maxLength={NAME_MAX_LENGTH} placeholder={text.namePlaceholder} />
      <Field
        id="phone"
        label={text.phone}
        type="tel"
        required
        maxLength={PHONE_INPUT_MAX_LENGTH}
        placeholder={text.phonePlaceholder}
      />
    </AuthForm>
  );
}
