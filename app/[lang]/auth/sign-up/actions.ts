'use server';

import type { AuthFormState } from '@/app/ui/auth-form';
import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { assignMissingUserColors } from '@/lib/user-colors';
import { redirect } from 'next/navigation';

export async function signUpWithEmail(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = formData.get('email') as string;

  if (!email) {
    return { error: { code: 'email_required' } };
  }

  // Restrict sign ups based on codeword
  if (formData.get('codeword') != process.env.CODEWORD) {
    return { error: { code: 'invalid_codeword' } };
  }

  const { error } = await auth.signUp.email({
    email,
    name: formData.get('name') as string,
    password: formData.get('password') as string,
  });

  if (error) {
    return { error: { code: error.code ?? 'sign_up_failed', message: error.message } };
  }

  // Give the new account its own colour for the schedule. Not worth failing the
  // sign-up over: without one, their walks show in a fallback colour.
  try {
    await assignMissingUserColors();
  } catch (colorError) {
    console.error('Could not assign a colour to the new user', colorError);
  }

  redirect(`/${localeFromFormData(formData)}/schedule`);
}
