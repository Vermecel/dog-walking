'use server';

import type { AuthFormState } from '@/app/ui/auth-form';
import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { cleanPhone } from '@/lib/phone';
import { setPhone } from '@/lib/profiles';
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

  // Checked before the account is made, so a bad number can't leave an account without one
  const phone = cleanPhone(String(formData.get('phone') ?? ''));
  if (!phone) {
    return { error: { code: 'phone_invalid' } };
  }

  // Restrict sign ups based on codeword
  if (formData.get('codeword') != process.env.CODEWORD) {
    return { error: { code: 'invalid_codeword' } };
  }

  const { data, error } = await auth.signUp.email({
    email,
    name: formData.get('name') as string,
    password: formData.get('password') as string,
  });

  if (error) {
    return { error: { code: error.code ?? 'sign_up_failed', message: error.message } };
  }

  // The account exists now, so a failure here can't undo it; they can still
  // add their number on their profile page, which asks for it when missing
  try {
    await setPhone(data.user.id, phone);
  } catch (phoneError) {
    console.error('Could not store the new user\'s phone number', phoneError);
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
