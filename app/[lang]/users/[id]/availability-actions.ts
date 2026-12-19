'use server';

import { refresh } from 'next/cache';
import {
  addException,
  addUnavailableDate,
  addWeeklyUnavailability,
  addWeeklyWalks,
  getRuleWeekday,
  isoWeekday,
  removeException,
  removeUnavailableDate,
  removeWeeklyUnavailability,
  removeWeeklyWalk,
} from '@/lib/availability';
import { auth } from '@/lib/auth/server';
import { parseDate, toISODate, today } from '@/lib/calendar';
import { getProfile, getRole, isUserId } from '@/lib/profiles';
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
  change: (userId: string) => Promise<AvailabilityResult>,
): Promise<AvailabilityResult> {
  const { data: session } = await auth.getSession();
  if (!session?.user) return { ok: false, code: 'not_signed_in' };
  if (!isUserId(userId) || !(await getProfile(userId))) return { ok: false, code: 'walker_not_found' };
  const isSelf = userId === session.user.id;
  if (!allowed[need](await getRole(session.user.id), isSelf)) return { ok: false, code: 'forbidden' };

  try {
    const result = await change(userId);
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
  return withPermission(input.userId, 'weekly', async (userId) => {
    const walkTimeIds = await validWalkTimes(input.walkTimeIds);
    if (!isWeekday(input.weekday) || !walkTimeIds) return invalid;
    return addWeeklyWalks(userId, input.weekday, walkTimeIds);
  });
}

export async function removeWeeklyWalkAction(input: { userId: string; weekday: number; walkTimeId: number }) {
  return withPermission(input.userId, 'weekly', async (userId) => {
    if (!isWeekday(input.weekday) || !Number.isInteger(input.walkTimeId)) return invalid;
    await removeWeeklyWalk(userId, input.weekday, input.walkTimeId);
    return { ok: true };
  });
}

export async function addWeeklyUnavailabilityAction(input: { userId: string; weekday: number; walkTimeIds: number[] }) {
  return withPermission(input.userId, 'add', async (userId) => {
    const walkTimeIds = await validWalkTimes(input.walkTimeIds);
    if (!isWeekday(input.weekday) || !walkTimeIds) return invalid;
    const released = await addWeeklyUnavailability(userId, input.weekday, walkTimeIds, toISODate(today()));
    return { ok: true, released };
  });
}

export async function removeWeeklyUnavailabilityAction(input: { userId: string; ruleId: number }) {
  return withPermission(input.userId, 'remove', async (userId) => {
    if (!Number.isInteger(input.ruleId)) return invalid;
    await removeWeeklyUnavailability(userId, input.ruleId);
    return { ok: true };
  });
}

// An exception makes them available on one date, so it needs the same
// permission as removing unavailability
export async function addExceptionAction(input: { userId: string; ruleId: number; date: string }) {
  return withPermission(input.userId, 'remove', async (userId) => {
    const date = upcomingDate(input.date);
    if (!date) return { ok: false, code: 'date_in_past' };
    const weekday = Number.isInteger(input.ruleId) ? await getRuleWeekday(userId, input.ruleId) : null;
    if (weekday === null) return invalid;
    if (isoWeekday(date) !== weekday) return { ok: false, code: 'exception_wrong_day' };
    await addException(input.ruleId, toISODate(date));
    return { ok: true };
  });
}

export async function removeExceptionAction(input: { userId: string; ruleId: number; date: string }) {
  return withPermission(input.userId, 'remove', async (userId) => {
    const date = typeof input.date === 'string' ? parseDate(input.date) : null;
    if (!date || !Number.isInteger(input.ruleId)) return invalid;
    await removeException(userId, input.ruleId, toISODate(date));
    return { ok: true };
  });
}

export async function addUnavailableDateAction(input: { userId: string; date: string; walkTimeIds: number[] }) {
  return withPermission(input.userId, 'add', async (userId) => {
    const date = upcomingDate(input.date);
    if (!date) return { ok: false, code: 'date_in_past' };
    const walkTimeIds = await validWalkTimes(input.walkTimeIds);
    if (!walkTimeIds) return invalid;
    const released = await addUnavailableDate(userId, toISODate(date), walkTimeIds);
    return { ok: true, released };
  });
}

export async function removeUnavailableDateAction(input: { userId: string; date: string; walkTimeId: number }) {
  return withPermission(input.userId, 'remove', async (userId) => {
    const date = typeof input.date === 'string' ? parseDate(input.date) : null;
    if (!date || !Number.isInteger(input.walkTimeId)) return invalid;
    await removeUnavailableDate(userId, toISODate(date), input.walkTimeId);
    return { ok: true };
  });
}
