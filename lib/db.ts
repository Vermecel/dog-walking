import { neon } from '@neondatabase/serverless';

// Runs SQL against the app's Neon database, e.g. await sql`SELECT 1`.
// Values inside ${...} are sent as parameters, never pasted into the SQL.
export const sql = neon(process.env.DATABASE_URL!);
