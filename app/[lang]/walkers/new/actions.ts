'use server';

import { redirect } from 'next/navigation';
import type { AuthFormState } from '@/app/ui/auth-form';
import { getMyRole } from '@/lib/auth/my-role';
import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { validName } from '@/lib/names';
import { cleanPhone } from '@/lib/phone';
import { canManageWalkers } from '@/lib/roles';
import { createWalker } from '@/lib/walkers';

// Adds a walker who hasn't signed up yet, then opens their profile
export async function addWalker(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };
  if (!canManageWalkers(await getMyRole(session.user.id))) return { error: { code: 'forbidden' } };

  const checkedName = validName(formData.get('name'));
  if ('error' in checkedName) return { error: { code: checkedName.error } };
  const rawPhone = formData.get('phone');
  const phone = typeof rawPhone === 'string' ? cleanPhone(rawPhone) : null;
  if (!phone) return { error: { code: 'phone_invalid' } };

  const result = await createWalker(checkedName.name, phone);
  if (result === 'phone_taken') return { error: { code: 'phone_taken' } };

  redirect(`/${localeFromFormData(formData)}/users/${result.id}`);
}
