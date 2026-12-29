// Roles and what each may do. Safe to import from browser code (no database
// access): the server enforces these rules in its actions, and the pages use
// the same functions to hide what someone can't do anyway.
//
// - null (the default), shown as "walker": can take an open walk themselves,
//   say when they can't walk (and take that back), and say whether they want
//   a second walker with them.
// - 'owner', a dog owner: can also add and edit walkers who haven't signed
//   up, assign any walk to anyone, set weekly walks, and say when someone
//   else can't walk or wants a second walker, and see the change log.
//   They're the only ones who see other people's email addresses.
// - 'admin': can do all of that except see email addresses, and also archive
//   walkers, change other people's roles, remove someone else's
//   unavailability, and see and set how available everyone is.
// - 'developer': the same as an admin, and can also view the app as if they
//   had another role (lib/auth/my-role.ts), delete entries from the change
//   log, and see and bring back archived walkers.
//
// Stored in user_profiles.role (see db/user_profiles.sql).

export const roles = ['owner', 'admin', 'developer'] as const;
export type Role = (typeof roles)[number] | null;

export function isRole(value: unknown): value is Role {
  return value === null || (roles as readonly unknown[]).includes(value);
}

// Developers may do everything admins may
const isAdmin = (role: Role) => role === 'admin' || role === 'developer';

// See other people's email addresses: dog owners only, not admins
export const canSeeEmails = (role: Role) => role === 'owner';

// View the app as if you had another role. Ask this about someone's actual
// role, never the one they're viewing as.
export const canViewAsRole = (role: Role) => role === 'developer';

// Add walkers who haven't signed up, and edit them
export const canManageWalkers = (role: Role) => role !== null;

// Archive walkers who haven't signed up (lib/walkers.ts)
export const canArchiveWalkers = (role: Role) => isAdmin(role);

// See archived walkers and bring them back: developers only, not admins
export const canRestoreWalkers = (role: Role) => role === 'developer';

// Assign any walk to anyone, change or remove assignments. Without a role you
// can only take an unassigned walk yourself.
export const canReassignWalks = (role: Role) => role !== null;

// Set and remove anyone's weekly walks ("Helga walks every Tuesday at 09:00")
export const canSetWeeklyWalks = (role: Role) => role !== null;

// Say when someone can't walk (weekly or on a date). Always allowed for yourself.
export const canAddUnavailability = (role: Role, isSelf: boolean) => isSelf || role !== null;

// Remove someone's unavailability. Always allowed for yourself.
export const canRemoveUnavailability = (role: Role, isSelf: boolean) => isSelf || isAdmin(role);

// Say whether someone needs or would like a second walker on their walks.
// Always allowed for yourself.
export const canSetWantsSecondWalker = (role: Role, isSelf: boolean) => isSelf || role !== null;

// Change someone else's role (never your own, so the last admin can't lock
// everyone out by accident)
export const canChangeRoles = (role: Role) => isAdmin(role);

// See and set how available someone is (lib/availability-levels.ts),
// including your own
export const canSetAvailabilityLevel = (role: Role) => isAdmin(role);

// Enter the dogs' bowel movements on a walk: anyone who walks it, and anyone
// with a role on any walk. Only from the day of the walk on (checked apart).
export const canRecordBowelMovements = (role: Role, walksIt: boolean) => walksIt || role !== null;

// See the change log: who was put on or taken off which walk, and by whom
export const canSeeChangeLog = (role: Role) => role !== null;

// Delete entries from the change log: developers only, not admins
export const canDeleteChangeLog = (role: Role) => role === 'developer';

// The choices in the role picker, lowest first, and the dictionary key for
// each ("walker" for null)
export const roleChoices: readonly Role[] = [null, 'owner', 'admin', 'developer'];
export const roleKey = (role: Role) => role ?? 'walker';

// The roles a developer can view the app as, by dictionary key
export const viewAsChoices = ['walker', 'owner', 'admin'] as const;
export type ViewAs = (typeof viewAsChoices)[number];

export function isViewAs(value: unknown): value is ViewAs {
  return (viewAsChoices as readonly unknown[]).includes(value);
}
