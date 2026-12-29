import { neon, type NeonQueryPromise } from '@neondatabase/serverless';

// Runs SQL against the app's Neon database, e.g. await sql`SELECT 1`.
// Values inside ${...} are sent as parameters, never pasted into the SQL.
export const sql = neon(process.env.DATABASE_URL!);

// Runs queries as one transaction (all or nothing) and records who is making
// the change, for the change log (db/walk_log.sql). Use it for everything that
// can change who walks. `reason`: why, if it isn't simply an edit of the walk.
export async function transactionAs(
  actorId: string,
  queries: NeonQueryPromise<false, false>[],
  reason: 'unavailable' | 'walker_archived' | '' = '',
) {
  const [, ...results] = await sql.transaction([
    sql`SELECT set_config('app.actor', ${actorId}, true), set_config('app.reason', ${reason}, true)`,
    ...queries,
  ]);
  return results;
}

// Whether a query failed on a UNIQUE constraint (optionally a specific one,
// e.g. 'user_profiles_phone_key')
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const { code, constraint: violated } = (error ?? {}) as { code?: string; constraint?: string };
  return code === '23505' && (constraint === undefined || violated === constraint);
}
