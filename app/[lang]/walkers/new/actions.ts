'use server';

import { redirect } from 'next/navigation';
import type { AuthFormState } from '@/app/ui/auth-form';
import { auth } from '@/lib/auth/server';
import { localeFromFormData } from '@/lib/i18n';
import { cleanName, NAME_MAX_LENGTH } from '@/lib/names';
import { cleanPhone } from '@/lib/phone';
import { getRole } from '@/lib/profiles';
import { canManageWalkers } from '@/lib/roles';
import { createWalker } from '@/lib/walkers';

// Adds a walker who hasn't signed up yet, then opens their profile
export async function addWalker(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };
  if (!canManageWalkers(await getRole(session.user.id))) return { error: { code: 'forbidden' } };

  const rawName = formData.get('name');
  const rawPhone = formData.get('phone');
  const name = typeof rawName === 'string' ? cleanName(rawName) : '';
  if (name === '') return { error: { code: 'name_required' } };
  if (name.length > NAME_MAX_LENGTH) return { error: { code: 'name_too_long' } };
  const phone = typeof rawPhone === 'string' ? cleanPhone(rawPhone) : null;
  if (!phone) return { error: { code: 'phone_invalid' } };

  const result = await createWalker(name, phone);
  if (result === 'phone_taken') return { error: { code: 'phone_taken' } };

  redirect(`/${localeFromFormData(formData)}/users/${result.id}`);
}
