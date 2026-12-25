'use client';

import { useActionState } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { AuthForm, errorText, Field } from '@/app/ui/auth-form';
import type { Locale } from '@/lib/i18n';
import { NAME_MAX_LENGTH } from '@/lib/names';
import { PHONE_INPUT_MAX_LENGTH } from '@/lib/phone';
import { signUpWithEmail } from './actions';

type SignUpFormProps = {
  locale: Locale;
  text: Dictionary['signUp'];
  errors: Dictionary['errors'];
};

export function SignUpForm({ locale, text, errors }: SignUpFormProps) {
  const [state, formAction, isPending] = useActionState(signUpWithEmail, null);

  return (
    <AuthForm
      action={formAction}
      locale={locale}
      title={text.title}
      error={errorText(errors, locale, state, 'sign_up_failed')}
      isPending={isPending}
      submitLabel={isPending ? text.submitting : text.submit}
    >
      <Field
        id="name"
        label={text.name}
        type="text"
        required
        autoComplete="name"
        maxLength={NAME_MAX_LENGTH}
        placeholder={text.namePlaceholder}
      />
      <Field id="email" label={text.email} type="email" required placeholder={text.emailPlaceholder} />
      <Field
        id="phone"
        label={text.phone}
        type="tel"
        required
        autoComplete="tel"
        maxLength={PHONE_INPUT_MAX_LENGTH}
        placeholder={text.phonePlaceholder}
      />
      <Field id="password" label={text.password} type="password" required placeholder="*****" />
      <Field id="codeword" label={text.codeword} type="text" required placeholder={text.codewordPlaceholder} />
    </AuthForm>
  );
}
