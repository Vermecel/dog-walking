'use server';

import { refresh } from 'next/cache';
import {
  addUnavailableDate,
  addUnavailablePeriod,
  addWeeklyUnavailability,
  addWeeklyWalks,
  MAX_PERIOD_DAYS,
  removeUnavailablePeriod,
  removeWeeklyUnavailability,
  removeWeeklyWalk,
  type PeriodEnd,
} from '@/lib/availability';
import { getMyRole } from '@/lib/auth/my-role';
import { auth } from '@/lib/auth/server';
import { addDays, parseDate, toISODate, today } from '@/lib/calendar';
import { getProfile, isUserId } from '@/lib/profiles';
import { canAddUnavailability, canRemoveUnavailability, canSetWeeklyWalks, type Role } from '@/lib/roles';
import { getWalkTimes } from '@/lib/walk-times';

// Weekly walks and unavailability on a profile page (lib/availability.ts).
// Server actions can be called with any input, so every value and permission
// (lib/roles.ts) is checked here, whatever the page already hid.

export type AvailabilityResult =
  | { ok: true; released?: number } // released: walks they were taken off
  | { ok: false; code: string; name?: string; time?: string };

type Need = 'weekly' | 'add' | 'remove';

const allowed: Record<Need, (role: Role, isSelf: boolean) => boolean> = {
  weekly: (role) => canSetWeeklyWalks(role),
  add: canAddUnavailability,
  remove: canRemoveUnavailability,
};

// Checks the session, the person and the permission; runs `change` if all is
// well, then re-renders the page
async function withPermission(
  userId: unknown,
  need: Need,
  change: (userId: string, actorId: string) => Promise<AvailabilityResult>,
): Promise<AvailabilityResult> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false, code: 'not_signed_in' };
  const profile = isUserId(userId) ? await getProfile(userId) : null;
  if (!isUserId(userId) || !profile || profile.archived) return { ok: false, code: 'walker_not_found' };
  const isSelf = userId === session.user.id;
  if (!allowed[need](await getMyRole(session.user.id), isSelf)) return { ok: false, code: 'forbidden' };

  try {
    const result = await change(userId, session.user.id);
    if (result.ok) refresh();
    return result;
  } catch (error) {
    console.error('Could not change availability', error);
    return { ok: false, code: 'availability_failed' };
  }
}

const isWeekday = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 7;

// Walk time ids that exist (at least one), or null
async function validWalkTimes(value: unknown): Promise<number[] | null> {
  if (!Array.isArray(value) || value.length === 0) return null;
  const known = new Set((await getWalkTimes()).map((walk) => walk.id));
  return value.every((id) => known.has(id)) ? [...new Set(value as number[])] : null;
}

// A date from today on ("2026-12-25"), or null
function upcomingDate(value: unknown): Date | null {
  const date = typeof value === 'string' ? parseDate(value) : null;
  return date && date >= today() ? date : null;
}

const invalid: AvailabilityResult = { ok: false, code: 'invalid_availability' };

export async function addWeeklyWalksAction(input: { userId: string; weekday: number; walkTimeIds: number[] }) {
  return withPermission(input.userId, 'weekly', async (userId, actorId) => {
    const walkTimeIds = await validWalkTimes(input.walkTimeIds);
    if (!isWeekday(input.weekday) || !walkTimeIds) return invalid;
    return addWeeklyWalks(actorId, userId, input.weekday, walkTimeIds);
  });
}

export async function removeWeeklyWalkAction(input: { userId: string; weekday: number; walkTimeId: number }) {
  return withPermission(input.userId, 'weekly', async (userId, actorId) => {
    if (!isWeekday(input.weekday) || !Number.isInteger(input.walkTimeId)) return invalid;
    await removeWeeklyWalk(actorId, userId, input.weekday, input.walkTimeId);
    return { ok: true };
  });
}

export async function addWeeklyUnavailabilityAction(input: { userId: string; weekday: number; walkTimeIds: number[] }) {
  return withPermission(input.userId, 'add', async (userId, actorId) => {
    const walkTimeIds = await validWalkTimes(input.walkTimeIds);
    if (!isWeekday(input.weekday) || !walkTimeIds) return invalid;
    const released = await addWeeklyUnavailability(actorId, userId, input.weekday, walkTimeIds);
    return { ok: true, released };
  });
}

export async function removeWeeklyUnavailabilityAction(input: { userId: string; ruleId: number }) {
  return withPermission(input.userId, 'remove', async (userId, actorId) => {
    if (!Number.isInteger(input.ruleId)) return invalid;
    await removeWeeklyUnavailability(actorId, userId, input.ruleId);
    return { ok: true };
  });
}

export async function addUnavailableDateAction(input: { userId: string; date: string; walkTimeIds: number[] }) {
  return withPermission(input.userId, 'add', async (userId, actorId) => {
    const date = upcomingDate(input.date);
    if (!date) return { ok: false, code: 'date_in_past' };
    const walkTimeIds = await validWalkTimes(input.walkTimeIds);
    if (!walkTimeIds) return invalid;
    const released = await addUnavailableDate(actorId, userId, toISODate(date), walkTimeIds);
    return { ok: true, released };
  });
}

type PeriodInput = { userId: string; first: PeriodEnd; last: PeriodEnd };

// Every walk from first to last, both included (e.g. a vacation)
export async function addUnavailablePeriodAction(input: PeriodInput) {
  return withPermission(input.userId, 'add', async (userId, actorId) => {
    const first = upcomingDate(input.first?.date);
    const last = upcomingDate(input.last?.date);
    if (!first || !last) return { ok: false, code: 'date_in_past' };

    const order = (await getWalkTimes()).map((walk) => walk.id); // earliest first
    const from = order.indexOf(input.first.walkTimeId);
    const until = order.indexOf(input.last.walkTimeId);
    if (from < 0 || until < 0) return invalid;
    if (last < first || (toISODate(last) === toISODate(first) && until < from)) return { ok: false, code: 'period_order' };
    if (last >= addDays(first, MAX_PERIOD_DAYS)) return { ok: false, code: 'period_too_long' };

    const released = await addUnavailablePeriod(
      actorId,
      userId,
      { date: toISODate(first), walkTimeId: order[from] },
      { date: toISODate(last), walkTimeId: order[until] },
    );
    return { ok: true, released };
  });
}

// The same walk as first and last removes just that one
export async function removeUnavailablePeriodAction(input: PeriodInput) {
  return withPermission(input.userId, 'remove', async (userId, actorId) => {
    const ends = [input.first, input.last].map((end) => {
      const date = typeof end?.date === 'string' ? parseDate(end.date) : null;
      return date && Number.isInteger(end.walkTimeId) ? { date: toISODate(date), walkTimeId: end.walkTimeId } : null;
    });
    const [first, last] = ends;
    if (!first || !last) return invalid;
    await removeUnavailablePeriod(actorId, userId, first, last);
    return { ok: true };
  });
}
