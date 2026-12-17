'use client';

import { useActionState } from 'react';
import type { Dictionary } from '@/app/[lang]/dictionaries';
import { AuthForm, errorText, Field } from '@/app/ui/auth-form';
import type { Locale } from '@/lib/i18n';
import { signInWithEmail } from './actions';

type SignInFormProps = {
  locale: Locale;
  text: Dictionary['signIn'];
  errors: Dictionary['errors'];
};

export function SignInForm({ locale, text, errors }: SignInFormProps) {
  const [state, formAction, isPending] = useActionState(signInWithEmail, null);

  return (
    <AuthForm
      action={formAction}
      locale={locale}
      title={text.title}
      error={errorText(errors, locale, state, 'sign_in_failed')}
      isPending={isPending}
      submitLabel={text.submit}
    >
      <Field id="email" label={text.email} type="email" required placeholder={text.emailPlaceholder} />
      <Field id="password" label={text.password} type="password" required placeholder="*****" />
    </AuthForm>
  );
}
