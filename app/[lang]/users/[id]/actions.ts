'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { getMyRole } from '@/lib/auth/my-role';
import { auth } from '@/lib/auth/server';
import { validName } from '@/lib/names';
import { cleanPhone } from '@/lib/phone';
import { localeFromFormData } from '@/lib/i18n';
import { isAvailabilityLevel } from '@/lib/availability-levels';
import { isUserId, setAvailabilityLevel, setPhone, setRole, setUserColor, setWantsSecondWalker } from '@/lib/profiles';
import {
  canArchiveWalkers,
  canChangeRoles,
  canManageWalkers,
  canRestoreWalkers,
  canSetAvailabilityLevel,
  canSetWantsSecondWalker,
  isRole,
} from '@/lib/roles';
import { isUserColor } from '@/lib/user-colors';
import { archiveWalker, restoreWalker, updateWalker } from '@/lib/walkers';

// What the profile forms get back. `code` names an entry in the dictionaries'
// "errors" section; `message` is Neon Auth's own (English) text, for codes
// the dictionaries don't cover.
export type ProfileFormState = { ok: true; error?: never } | { error: { code: string; message?: string } } | null;

// Accounts: these actions only ever change the signed-in user. Their id comes
// from the session, never from the form, so nobody can edit someone else.
// Walkers who haven't signed up (walkerId in the form) can be edited by anyone
// with a role and archived by admins only (lib/roles.ts). The database
// calls only touch rows that are still such walkers, so an account's id in
// walkerId changes nothing.

export async function updateProfile(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  const user = session?.user;
  if (!user) return { error: { code: 'not_signed_in' } };

  const checkedName = validName(formData.get('name'));
  const color = formData.get('color');
  const rawPhone = formData.get('phone');
  if ('error' in checkedName) return { error: { code: checkedName.error } };
  const { name } = checkedName;
  if (!isUserColor(color)) return { error: { code: 'invalid_color' } };
  const phone = typeof rawPhone === 'string' ? cleanPhone(rawPhone) : null;
  if (!phone) return { error: { code: 'phone_invalid' } };

  const walkerId = formData.get('walkerId');
  if (walkerId !== null) {
    if (!isUserId(walkerId)) return { error: { code: 'walker_not_found' } };
    if (!canManageWalkers(await getMyRole(user.id))) return { error: { code: 'forbidden' } };
    const result = await updateWalker(walkerId, { name, phone, color });
    refresh();
    return result === 'ok' ? { ok: true } : { error: { code: result } };
  }

  // The colour first: it's the one that can be refused (already taken)
  if (!(await setUserColor(user.id, color))) {
    refresh(); // show who took it
    return { error: { code: 'color_taken' } };
  }

  if (!(await setPhone(user.id, phone))) return { error: { code: 'phone_taken' } };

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

export async function archiveWalkerAction(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };

  if (!canArchiveWalkers(await getMyRole(session.user.id))) return { error: { code: 'forbidden' } };

  const walkerId = formData.get('walkerId');
  if (!isUserId(walkerId) || !(await archiveWalker(session.user.id, walkerId))) {
    return { error: { code: 'walker_not_found' } };
  }
  redirect(`/${localeFromFormData(formData)}/schedule`);
}

// Brings back an archived walker (developers only)
export async function restoreWalkerAction(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };
  if (!canRestoreWalkers(await getMyRole(session.user.id))) return { error: { code: 'forbidden' } };

  const walkerId = formData.get('walkerId');
  if (!isUserId(walkerId) || !(await restoreWalker(walkerId))) {
    return { error: { code: 'walker_not_found' } };
  }
  refresh(); // the profile then shows everything again
  return { ok: true };
}

// Changes someone else's role. Admins only, and never your own role, so the
// last admin can't accidentally remove themselves.
export async function changeRole(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };
  if (!canChangeRoles(await getMyRole(session.user.id))) return { error: { code: 'forbidden' } };

  const userId = formData.get('userId');
  const rawRole = formData.get('role');
  const role = rawRole === '' ? null : rawRole; // the form sends '' for walker
  if (!isUserId(userId) || !isRole(role)) return { error: { code: 'invalid_role' } };
  if (userId === session.user.id) return { error: { code: 'cannot_change_own_role' } };

  if (!(await setRole(userId, role))) return { error: { code: 'walker_not_found' } };
  refresh();
  return { ok: true };
}

// Admins: set how available someone is (anyone, themselves included)
export async function changeAvailabilityLevel(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };
  if (!canSetAvailabilityLevel(await getMyRole(session.user.id))) return { error: { code: 'forbidden' } };

  const userId = formData.get('userId');
  const level = Number(formData.get('level'));
  if (!isUserId(userId) || !isAvailabilityLevel(level)) return { error: { code: 'invalid_availability_level' } };

  if (!(await setAvailabilityLevel(userId, level))) return { error: { code: 'walker_not_found' } };
  refresh();
  return { ok: true };
}

// Whether someone needs or would like a second walker: yourself, or anyone
// if you have a role
export async function changeWantsSecondWalker(_prev: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { error: { code: 'not_signed_in' } };

  const userId = formData.get('userId');
  if (!isUserId(userId)) return { error: { code: 'walker_not_found' } };
  const isSelf = userId === session.user.id;
  if (!canSetWantsSecondWalker(await getMyRole(session.user.id), isSelf)) return { error: { code: 'forbidden' } };

  // A checkbox: sent as "on" when ticked, missing when not
  const wants = formData.get('wants') === 'on';
  if (!(await setWantsSecondWalker(userId, wants))) return { error: { code: 'walker_not_found' } };
  refresh();
  return { ok: true };
}
