-- Who walks the dogs when, and each user's colour in the schedule.
-- Users are Neon Auth's accounts (neon_auth."user"). Safe to run more than once.

-- One row per assigned slot: a date plus one of the walk_times. A slot without
-- a row is unassigned. Deleting a user or a walk time removes its assignments.
CREATE TABLE IF NOT EXISTS walk_assignments (
  walk_date    date    NOT NULL,
  note         text, -- optional, shown under the time
  walk_time_id integer NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  user_id      uuid    NOT NULL REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  PRIMARY KEY (walk_date, walk_time_id)  -- at most one person per slot
);

-- Each user's colour: a name from the palette in lib/user-colors.ts.
-- UNIQUE: no two users share a colour.
CREATE TABLE IF NOT EXISTS user_colors (
  user_id uuid PRIMARY KEY REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  color   text NOT NULL UNIQUE
);

-- Examples (look up ids with: SELECT id, name FROM neon_auth."user";)
--
-- Assign a slot, or reassign it to someone else:
--   INSERT INTO walk_assignments (walk_date, walk_time_id, user_id)
--   SELECT '2026-12-18', t.id, u.id
--   FROM walk_times t, neon_auth."user" u
--   WHERE t.walk_time = '07:30' AND u.name = 'Nina'
--   ON CONFLICT (walk_date, walk_time_id) DO UPDATE SET user_id = EXCLUDED.user_id;
--
-- Unassign a slot:
--   DELETE FROM walk_assignments a USING walk_times t
--   WHERE a.walk_time_id = t.id AND a.walk_date = '2026-12-18' AND t.walk_time = '07:30';
--
-- Change someone's colour (must be unused, and one of the palette's names):
--   UPDATE user_colors SET color = 'teal'
--   WHERE user_id = (SELECT id FROM neon_auth."user" WHERE name = 'Nina');
