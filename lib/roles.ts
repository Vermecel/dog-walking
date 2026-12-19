// Roles and what each may do. Safe to import from browser code (no database
// access): the server enforces these rules in its actions, and the pages use
// the same functions to hide what someone can't do anyway.
//
// - null (the default), shown as "walker": can take an open walk themselves.
// - 'owner', a dog owner: can also add and edit walkers who haven't signed
//   up, and assign any walk to anyone.
// - 'admin': can do all of that, and also remove walkers and change other
//   people's roles.
//
// Stored in user_profiles.role (see db/user_profiles.sql).

export const roles = ['owner', 'admin'] as const;
export type Role = (typeof roles)[number] | null;

export function isRole(value: unknown): value is Role {
  return value === null || (roles as readonly unknown[]).includes(value);
}

// Add walkers who haven't signed up, and edit them
export const canManageWalkers = (role: Role) => role !== null;

// Remove walkers who haven't signed up (and with them, their walks)
export const canRemoveWalkers = (role: Role) => role === 'admin';

// Assign any walk to anyone, change or remove assignments. Without a role you
// can only take an unassigned walk yourself.
export const canReassignWalks = (role: Role) => role !== null;

// Change someone else's role (never your own, so the last admin can't lock
// everyone out by accident)
export const canChangeRoles = (role: Role) => role === 'admin';

// The choices in the role picker, lowest first, and the dictionary key for
// each ("walker" for null)
export const roleChoices: readonly Role[] = [null, 'owner', 'admin'];
export const roleKey = (role: Role) => role ?? 'walker';
