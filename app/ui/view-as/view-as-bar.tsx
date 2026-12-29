import type { Dictionary } from '@/app/[lang]/dictionaries';
import { canViewAsRole, roleKey, type Role } from '@/lib/roles';
import { ViewAsSelect } from './view-as-select';

type ViewAsBarProps = {
  roles: { actual: Role; current: Role }; // from getMyRoles
  text: Dictionary['viewAs'];
  roleNames: Dictionary['roles'];
};

// Developers: choose which role to view the app as. Goes by their actual role,
// so it stays there to switch back. Nobody else gets it.
export function ViewAsBar({ roles: { actual, current }, text, roleNames }: ViewAsBarProps) {
  if (!canViewAsRole(actual)) return null;
  const isOther = current !== actual;

  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-4 py-2 text-sm outline-1 ${
        isOther
          ? 'bg-amber-50 text-amber-900 outline-amber-300 dark:bg-amber-500/10 dark:text-amber-100 dark:outline-amber-500/40'
          : 'outline-gray-300 dark:outline-white/10'
      }`}
    >
      <ViewAsSelect current={roleKey(current)} label={text.label} roleNames={roleNames} />
      {isOther && <p>{text.note}</p>}
    </div>
  );
}
