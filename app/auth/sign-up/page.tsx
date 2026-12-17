'use client';

import { useActionState } from 'react';
import { signUpWithEmail } from './actions';
import { AuthForm, Field } from '@/app/ui/auth-form';

export default function SignUpForm() {
  const [state, formAction, isPending] = useActionState(signUpWithEmail, null);

  return (
    <AuthForm
      action={formAction}
      title="Create new account"
      error={state?.error}
      isPending={isPending}
      submitLabel={isPending ? 'Creating account...' : 'Create Account'}
    >
      <Field id="name" label="Name" type="text" required placeholder="John Doe" />
      <Field id="email" label="Email address" type="email" required placeholder="john@my-company.com" />
      <Field id="password" label="Password" type="password" required placeholder="*****" />
      <Field id="codeword" label="Codeword" type="text" required placeholder="Provided by admin" />
    </AuthForm>
  );
}
