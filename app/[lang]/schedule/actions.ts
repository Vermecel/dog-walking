'use server';

import { refresh } from 'next/cache';
import { cookies } from 'next/headers';
import { auth } from '@/lib/auth/server';
import { parseDate } from '@/lib/calendar';
import { cleanNote, NOTE_MAX_LENGTH } from '@/lib/notes';
import { getRole } from '@/lib/profiles';
import { canReassignWalks } from '@/lib/roles';
import { setAssignment, takeFreeSlot, takeSecondSpot } from '@/lib/walk-assignments';
import { isWeekLayout, WEEK_LAYOUT_COOKIE, type WeekLayout } from '@/lib/week-layout';

export type AssignWalkInput = {
  date: string; // "2026-12-18"
  walkTimeId: number;
  userId: string | null; // null = unassign (which also removes the second walker and the note)
  secondUserId: string | null; // optional second walker; needs a first
  note: string; // free text; empty = no note
};

export type AssignWalkResult =
  | { ok: true }
  | { ok: false; reason: 'signed_out' | 'invalid' | 'forbidden' | 'taken' | 'unavailable' | 'failed' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Assigns a walk slot to someone with an optional note, or unassigns it.
// Anyone with a role may do this; without one (a walker), you may only take
// an unassigned walk yourself, or join a walk as its second walker if that
// spot is free (see lib/roles.ts). Nobody can be given a walk
// they've said they can't do (lib/availability.ts). Server actions can be called directly, with any
// input, so every value is checked here, whatever the form already checked.
export async function assignWalk(input: AssignWalkInput): Promise<AssignWalkResult> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false, reason: 'signed_out' };

  const date = parseDate(input.date);
  const isId = (value: unknown) => value === null || (typeof value === 'string' && UUID.test(value));
  const validUsers =
    isId(input.userId) &&
    isId(input.secondUserId) &&
    (input.secondUserId === null || (input.userId !== null && input.secondUserId !== input.userId));
  if (!date || !Number.isInteger(input.walkTimeId) || !validUsers || typeof input.note !== 'string') {
    return { ok: false, reason: 'invalid' };
  }

  const note = input.userId ? cleanNote(input.note) : null;
  if (note !== null && note.length > NOTE_MAX_LENGTH) {
    return { ok: false, reason: 'invalid' };
  }

  const role = await getRole(session.user.id);
  try {
    if (canReassignWalks(role)) {
      if ((await setAssignment(date, input.walkTimeId, input.userId, input.secondUserId, note)) === 'unavailable') {
        return { ok: false, reason: 'unavailable' };
      }
    } else {
      const me = session.user.id;
      let result;
      if (input.userId === me && input.secondUserId === null) {
        result = await takeFreeSlot(date, input.walkTimeId, me, note);
      } else if (input.secondUserId === me) {
        result = await takeSecondSpot(date, input.walkTimeId, me); // the note isn't theirs to change
      } else {
        return { ok: false, reason: 'forbidden' };
      }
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

// Saves how this browser lays out the week view (lib/week-layout.ts). Setting
// the cookie re-renders the schedule with the new layout.
export async function setWeekLayout(layout: WeekLayout): Promise<void> {
  if (!isWeekLayout(layout)) return;
  (await cookies()).set(WEEK_LAYOUT_COOKIE, layout, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
}
