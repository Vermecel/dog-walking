'use server';

import { refresh } from 'next/cache';
import { auth } from '@/lib/auth/server';
import { parseDate } from '@/lib/calendar';
import { cleanNote, NOTE_MAX_LENGTH } from '@/lib/notes';
import { getRole } from '@/lib/profiles';
import { canReassignWalks } from '@/lib/roles';
import { setAssignment, takeFreeSlot } from '@/lib/walk-assignments';

export type AssignWalkInput = {
  date: string; // "2026-12-18"
  walkTimeId: number;
  userId: string | null; // null = unassign (which also removes the note)
  note: string; // free text; empty = no note
};

export type AssignWalkResult =
  | { ok: true }
  | { ok: false; reason: 'signed_out' | 'invalid' | 'forbidden' | 'taken' | 'unavailable' | 'failed' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Assigns a walk slot to someone with an optional note, or unassigns it.
// Anyone with a role may do this; without one (a walker), you may only take
// an unassigned walk yourself (see lib/roles.ts). Nobody can be given a walk
// they've said they can't do (lib/availability.ts). Server actions can be called directly, with any
// input, so every value is checked here, whatever the form already checked.
export async function assignWalk(input: AssignWalkInput): Promise<AssignWalkResult> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false, reason: 'signed_out' };

  const date = parseDate(input.date);
  const validUser = input.userId === null || (typeof input.userId === 'string' && UUID.test(input.userId));
  if (!date || !Number.isInteger(input.walkTimeId) || !validUser || typeof input.note !== 'string') {
    return { ok: false, reason: 'invalid' };
  }

  const note = input.userId ? cleanNote(input.note) : null;
  if (note !== null && note.length > NOTE_MAX_LENGTH) {
    return { ok: false, reason: 'invalid' };
  }

  const role = await getRole(session.user.id);
  try {
    if (canReassignWalks(role)) {
      if ((await setAssignment(date, input.walkTimeId, input.userId, note)) === 'unavailable') {
        return { ok: false, reason: 'unavailable' };
      }
    } else {
      if (input.userId !== session.user.id) return { ok: false, reason: 'forbidden' };
      const result = await takeFreeSlot(date, input.walkTimeId, input.userId, note);
      if (result !== 'ok') return { ok: false, reason: result };
    }
  } catch (error) {
    // e.g. the walk time or user was deleted meanwhile
    console.error('Could not save walk assignment', error);
    return { ok: false, reason: 'failed' };
  }

  refresh(); // re-render the schedule with the change
  return { ok: true };
}
