import { cookies } from 'next/headers';
import { getRole } from '@/lib/profiles';
import { canViewAsRole, isViewAs, type Role } from '@/lib/roles';

// Holds the role a developer is viewing the app as (a ViewAs; none: their own)
export const VIEW_AS_COOKIE = 'view-as';

// The signed-in user's actual role, and the one that counts right now. They
// only differ for a developer viewing the app as another role; for anyone
// else the cookie is ignored, so setting it by hand gains nothing.
export async function getMyRoles(userId: string): Promise<{ actual: Role; current: Role }> {
  const [actual, store] = await Promise.all([getRole(userId), cookies()]);
  const viewAs = store.get(VIEW_AS_COOKIE)?.value;
  if (!canViewAsRole(actual) || !isViewAs(viewAs)) return { actual, current: actual };
  return { actual, current: viewAs === 'walker' ? null : viewAs };
}

// What the signed-in user may do goes by this role, on pages and in server
// actions alike, so viewing as a walker behaves exactly like being one. Use
// it instead of getRole for the person who's signed in.
export async function getMyRole(userId: string): Promise<Role> {
  return (await getMyRoles(userId)).current;
}
