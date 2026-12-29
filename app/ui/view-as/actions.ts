'use server';

import { cookies } from 'next/headers';
import { VIEW_AS_COOKIE } from '@/lib/auth/my-role';
import { auth } from '@/lib/auth/server';
import { getRole } from '@/lib/profiles';
import { canViewAsRole, isViewAs, type ViewAs } from '@/lib/roles';

// Developers: view the app as another role, or (null) as themselves again.
// Lasts until the browser closes. Changing the cookie re-renders the page.
export async function setViewAs(viewAs: ViewAs | null): Promise<void> {
  const { data: session } = await auth.getSession();
  if (!session?.user || !canViewAsRole(await getRole(session.user.id))) return;

  const store = await cookies();
  if (isViewAs(viewAs)) store.set(VIEW_AS_COOKIE, viewAs, { path: '/', sameSite: 'lax', httpOnly: true });
  else store.delete(VIEW_AS_COOKIE);
}
