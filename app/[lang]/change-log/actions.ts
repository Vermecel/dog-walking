'use server';

import { refresh } from 'next/cache';
import { getMyRole } from '@/lib/auth/my-role';
import { auth } from '@/lib/auth/server';
import { canDeleteChangeLog } from '@/lib/roles';
import { deleteLogEntries, isLogId } from '@/lib/walk-log';

export type DeleteResult = { ok: true } | { ok: false; code: 'not_signed_in' | 'forbidden' | 'change_log_delete_failed' };

// Deletes entries from the change log (developers only). The walks themselves
// don't change.
export async function deleteEntries(ids: string[]): Promise<DeleteResult> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false, code: 'not_signed_in' };
  if (!canDeleteChangeLog(await getMyRole(session.user.id))) return { ok: false, code: 'forbidden' };
  if (!Array.isArray(ids) || !ids.every(isLogId)) return { ok: false, code: 'change_log_delete_failed' };

  try {
    await deleteLogEntries(ids);
  } catch (error) {
    console.error('Could not delete change log entries', error);
    return { ok: false, code: 'change_log_delete_failed' };
  }
  refresh();
  return { ok: true };
}
