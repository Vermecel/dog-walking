-- Who walks the dogs when. (Each user's colour is in user_profiles.sql.)
-- Run user_profiles.sql first. Safe to run more than once.

-- One row per assigned slot: a date plus one of the walk_times. A slot without
-- a row falls back to its weekly walker, if any (availability.sql); a row
-- without a user_id means nobody walks it that day. Deleting a user or a walk
-- time removes its assignments.
CREATE TABLE IF NOT EXISTS walk_assignments (
  walk_date    date    NOT NULL,
  note         text, -- optional, shown under the time
  walk_time_id integer NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  -- An account or a walker who hasn't signed up (user_profiles.sql). ON UPDATE
  -- CASCADE moves a walker's walks to their account when they sign up.
  user_id      uuid    REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE CASCADE,
  PRIMARY KEY (walk_date, walk_time_id)  -- at most one row per slot
);

-- An optional second walker, who walks along with user_id. Only set when
-- there is a first walker, and never the same person. Deleting them just
-- clears this.
ALTER TABLE walk_assignments ADD COLUMN IF NOT EXISTS second_user_id uuid
  REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE SET NULL;
DO $$ BEGIN
  ALTER TABLE walk_assignments ADD CONSTRAINT walk_assignments_second_walker CHECK (
    second_user_id IS NULL OR (user_id IS NOT NULL AND second_user_id <> user_id)
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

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
