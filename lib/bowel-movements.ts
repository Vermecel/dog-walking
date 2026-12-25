import { type BowelCounts, type BowelKind } from './bowel-kinds';
import { sql } from './db';

// The dogs and what they did per walk (see db/dogs.sql and lib/bowel-kinds.ts)

export type Dog = { id: number; name: string };

export async function getDogs(): Promise<Dog[]> {
  return (await sql`SELECT id, name FROM dogs ORDER BY id`) as Dog[];
}

// Everything entered from `first` to `last` (YYYY-MM-DD, both included), keyed
// with bowelKey. A plain object, so it can be sent to the browser.
export async function getBowelMovements(first: string, last: string): Promise<Record<string, BowelCounts>> {
  const rows = (await sql`
    SELECT to_char(walk_date, 'YYYY-MM-DD') AS date, walk_time_id, dog_id, solid, soft, diarrhoea, constipation, urine
    FROM bowel_movements
    WHERE walk_date BETWEEN ${first}::date AND ${last}::date
  `) as ({ date: string; walk_time_id: number; dog_id: number } & BowelCounts)[];

  return Object.fromEntries(
    rows.map(({ date, walk_time_id, dog_id, ...counts }) => [`${date}|${walk_time_id}|${dog_id}`, counts]),
  );
}

// One button press (see pressBowelKind): one more of this kind, or urine on or
// off. Done in one statement, so two people pressing at once both count.
// Returns the dog's new counts, or null if there's no such dog or walk time.
export async function pressBowelMovement(
  date: string,
  walkTimeId: number,
  dogId: number,
  kind: BowelKind,
  userId: string,
): Promise<BowelCounts | null> {
  const rows = (await sql`
    INSERT INTO bowel_movements (walk_date, walk_time_id, dog_id, solid, soft, diarrhoea, constipation, urine, updated_by)
    SELECT ${date}::date, ${walkTimeId}, d.id,
      (${kind} = 'solid')::int, (${kind} = 'soft')::int, (${kind} = 'diarrhoea')::int,
      (${kind} = 'constipation')::int, (${kind} = 'urine')::int,
      (SELECT user_id FROM user_profiles WHERE user_id = ${userId}::uuid)
    FROM dogs AS d, walk_times AS t
    WHERE d.id = ${dogId} AND t.id = ${walkTimeId}
    ON CONFLICT (walk_date, walk_time_id, dog_id) DO UPDATE SET
      solid = bowel_movements.solid + EXCLUDED.solid,
      soft = bowel_movements.soft + EXCLUDED.soft,
      diarrhoea = bowel_movements.diarrhoea + EXCLUDED.diarrhoea,
      constipation = bowel_movements.constipation + EXCLUDED.constipation,
      urine = CASE WHEN EXCLUDED.urine = 1 THEN 1 - LEAST(bowel_movements.urine, 1) ELSE bowel_movements.urine END,
      updated_by = EXCLUDED.updated_by,
      updated_at = now()
    RETURNING solid, soft, diarrhoea, constipation, urine
  `) as BowelCounts[];
  return rows[0] ?? null;
}

// Clears everything entered for one dog on one walk
export async function clearBowelMovements(date: string, walkTimeId: number, dogId: number): Promise<void> {
  await sql`DELETE FROM bowel_movements WHERE walk_date = ${date}::date AND walk_time_id = ${walkTimeId} AND dog_id = ${dogId}`;
}

// Whether someone walks this slot (first or second walker, assigned or weekly)
export async function walksSlot(userId: string, date: string, walkTimeId: number): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM effective_schedule(${date}::date, ${date}::date)
    WHERE walk_time_id = ${walkTimeId} AND (user_id = ${userId}::uuid OR second_user_id = ${userId}::uuid)
  `;
  return rows.length > 0;
}
