'use server';

import { refresh } from 'next/cache';
import { auth } from '@/lib/auth/server';
import { cleanName, NAME_MAX_LENGTH } from '@/lib/names';
import { cleanPhone } from '@/lib/phone';
import { setPhone, setUserColor } from '@/lib/profiles';
import { isUserColor } from '@/lib/user-colors';

// What the profile forms get back. `code` names an entry in the dictionaries'
// "errors" section; `message` is Neon Auth's own (English) text, for codes
// the dictionaries don't cover.
export type ProfileFormState = { ok: true; error?: never } | { error: { code: string; message?: string } } | null;

// Both actions only ever change the signed-in user: the user id comes from
// the session, never from the form, so nobody can edit someone else.

export async function updateProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  const user = session?.user;
  if (!user) return { error: { code: 'not_signed_in' } };

  const rawName = formData.get('name');
  const color = formData.get('color');
  const rawPhone = formData.get('phone');
  if (typeof rawName !== 'string') return { error: { code: 'name_required' } };
  const name = cleanName(rawName);
  if (name === '') return { error: { code: 'name_required' } };
  if (name.length > NAME_MAX_LENGTH) return { error: { code: 'name_too_long' } };
  if (!isUserColor(color)) return { error: { code: 'invalid_color' } };
  const phone = typeof rawPhone === 'string' ? cleanPhone(rawPhone) : null;
  if (!phone) return { error: { code: 'phone_invalid' } };

  // The colour first: it's the one that can be refused (already taken)
  if (!(await setUserColor(user.id, color))) {
    refresh(); // show who took it
    return { error: { code: 'color_taken' } };
  }

  await setPhone(user.id, phone);

  if (name !== user.name) {
    const { error } = await auth.updateUser({ name });
    if (error) return { error: { code: error.code ?? 'profile_update_failed', message: error.message } };
  }

  refresh();
  return { ok: true };
}

export async function changePassword(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };

  const currentPassword = formData.get('currentPassword');
  const newPassword = formData.get('newPassword');
  const confirmPassword = formData.get('confirmPassword');
  if (typeof currentPassword !== 'string' || currentPassword === '') return { error: { code: 'password_required' } };
  if (typeof newPassword !== 'string' || newPassword === '') return { error: { code: 'password_required' } };
  if (newPassword !== confirmPassword) return { error: { code: 'password_mismatch' } };
  if (newPassword === currentPassword) return { error: { code: 'password_unchanged' } };

  const { error } = await auth.changePassword({
    currentPassword,
    newPassword,
    revokeOtherSessions: true, // sign out other devices, in case the old password leaked
  });
  if (error) {
    // Neon reports a wrong current password the same way as a failed sign-in
    const code = error.code === 'invalid_credentials' ? 'invalid_password' : error.code;
    return { error: { code: code ?? 'password_change_failed', message: error.message } };
  }

  return { ok: true };
}
