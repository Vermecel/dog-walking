'use server';

import type { AuthFormState } from '@/app/ui/auth-form';
import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { redirect } from 'next/navigation';

export async function signInWithEmail(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const { error } = await auth.signIn.email({
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  });

  if (error) {
    return { error: { code: error.code ?? 'sign_in_failed', message: error.message } };
  }

  redirect(`/${localeFromFormData(formData)}/schedule`);
}
