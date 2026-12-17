'use server';

import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { redirect } from 'next/navigation';

export async function signOut(formData: FormData) {
  await auth.signOut();
  redirect(`/${localeFromFormData(formData)}`);
}
