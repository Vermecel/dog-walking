import { neon } from '@neondatabase/serverless';

// Runs SQL against the app's Neon database, e.g. await sql`SELECT 1`.
// Values inside ${...} are sent as parameters, never pasted into the SQL.
export const sql = neon(process.env.DATABASE_URL!);

// Whether a query failed on a UNIQUE constraint (optionally a specific one,
// e.g. 'user_profiles_phone_key')
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const { code, constraint: violated } = (error ?? {}) as { code?: string; constraint?: string };
  return code === '23505' && (constraint === undefined || violated === constraint);
}
