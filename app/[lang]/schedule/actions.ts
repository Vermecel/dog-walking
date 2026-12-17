'use server';

import { refresh } from 'next/cache';
import { auth } from '@/lib/auth/server';
import { parseDate } from '@/lib/calendar';
import { setAssignment } from '@/lib/walk-assignments';

export type AssignWalkInput = {
  date: string; // "2026-12-18"
  walkTimeId: number;
  userId: string | null; // null = unassign
};

export type AssignWalkResult = { ok: true } | { ok: false; reason: 'signed_out' | 'invalid' | 'failed' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Assigns a walk slot to someone, or unassigns it. Any signed-in user may do
// this. Server actions can be called directly, so every input is checked here.
export async function assignWalk(input: AssignWalkInput): Promise<AssignWalkResult> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false, reason: 'signed_out' };

  const date = parseDate(input.date);
  const validUser = input.userId === null || UUID.test(input.userId);
  if (!date || !Number.isInteger(input.walkTimeId) || !validUser) {
    return { ok: false, reason: 'invalid' };
  }

  try {
    await setAssignment(date, input.walkTimeId, input.userId);
  } catch (error) {
    // e.g. the walk time or user was deleted meanwhile
    console.error('Could not save walk assignment', error);
    return { ok: false, reason: 'failed' };
  }

  refresh(); // re-render the schedule with the change
  return { ok: true };
}
