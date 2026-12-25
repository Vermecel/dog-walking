'use server';

import type { AuthFormState } from '@/app/ui/auth-form';
import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { validName } from '@/lib/names';
import { cleanPhone } from '@/lib/phone';
import { claimWalker, hasWalkerWithPhone } from '@/lib/walkers';
import { redirect } from 'next/navigation';

export async function signUpWithEmail(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const email = formData.get('email') as string;

  if (!email) {
    return { error: { code: 'email_required' } };
  }

  // Tidied and checked like on the profile page (lib/names.ts)
  const checkedName = validName(formData.get('name'));
  if ('error' in checkedName) {
    return { error: { code: checkedName.error } };
  }

  const phone = cleanPhone(String(formData.get('phone') ?? ''));
  if (!phone) {
    return { error: { code: 'phone_invalid' } };
  }

  // Restrict sign ups based on codeword
  if (formData.get('codeword') != process.env.CODEWORD) {
    return { error: { code: 'invalid_codeword' } };
  }

  // Only people added as a walker can sign up: their phone number must match
  // one. Checked after the codeword, so strangers can't use this form to find
  // out which numbers are registered.
  if (!(await hasWalkerWithPhone(phone))) {
    return { error: { code: 'no_walker_match' } };
  }

  const { data, error } = await auth.signUp.email({
    email,
    name: checkedName.name,
    password: formData.get('password') as string,
  });

  if (error) {
    return { error: { code: error.code ?? 'sign_up_failed', message: error.message } };
  }

  // The new account takes over the walker: their colour, phone number and
  // walks move to it, and the walker itself is gone. The account's name and
  // password are the ones from this form. The account exists by now, so a
  // failure here can't undo the sign-up; it's logged to sort out by hand.
  try {
    if (!(await claimWalker(phone, data.user.id))) {
      console.error('Sign-up: the walker with this phone number was gone; account', data.user.id, 'got a profile of its own');
    }
  } catch (claimError) {
    console.error('Sign-up: could not hand the walker over to account', data.user.id, claimError);
  }

  redirect(`/${localeFromFormData(formData)}/schedule`);
}
