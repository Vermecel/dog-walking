'use client';

import { useActionState } from 'react';
import { signInWithEmail } from './actions';
import { AuthForm, Field } from '@/app/ui/auth-form';

export default function SignInForm() {
  const [state, formAction, isPending] = useActionState(signInWithEmail, null);

  return (
    <AuthForm
      action={formAction}
      title="Sign in to your account"
      error={state?.error}
      isPending={isPending}
      submitLabel="Sign in"
    >
      <Field id="email" label="Email address" type="email" required placeholder="john@my-company.com" />
      <Field id="password" label="Password" type="password" required placeholder="*****" />
    </AuthForm>
  );
}
