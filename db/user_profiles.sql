-- Everyone who can walk the dogs. Safe to run more than once. Run before
-- walk_assignments.sql, whose user_id points here.
--
-- One row per person, of two kinds:
-- - an account: user_id is their Neon Auth id (neon_auth."user"), name is
--   NULL (Neon Auth holds it);
-- - a walker who hasn't signed up yet: user_id is a generated id, name is
--   set, and so is phone. When someone signs up with that phone number,
--   lib/walkers.ts claimWalker changes user_id to their new account's id and
--   clears name: their colour, phone number and (through walk_assignments'
--   ON UPDATE CASCADE) walks move to the account in one statement.
--
-- No foreign key to neon_auth."user", since walkers have no account yet.
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Only for walkers who haven't signed up (see above)
  name       text,
  -- Compact form, as lib/phone.ts stores it: optional +, then 8 to 15 digits.
  -- UNIQUE, because sign-up matches walkers by it. Required by the forms, but
  -- empty for accounts made before that.
  phone      text UNIQUE CHECK (phone ~ '^\+?[0-9]{8,15}$'),
  -- Colour in the schedule: an id from lib/user-color-palette.ts. UNIQUE: no
  -- two people share one. Empty only if every palette colour is taken.
  color      text UNIQUE,
  -- What they may do (see lib/roles.ts): NULL is the default, a walker;
  -- 'owner' is a dog owner; 'admin' can do more; 'developer' is
  -- an admin who can also view the app as another role. Separate from
  -- neon_auth."user".role, which belongs to Neon Auth's admin plugin.
  role       text CHECK (role IN ('owner', 'admin', 'developer')),
  -- How available they are, set by admins (see lib/availability-levels.ts):
  -- 0 emergencies only, 1 their weekly walks only, 2 extra walks now and
  -- then, 3 flexible, 4 actively seeking walks. NULL: not set yet.
  availability_level smallint CHECK (availability_level BETWEEN 0 AND 4),
  -- Needs or would like someone walking with them: the schedule then shows
  -- an open second spot next to them (see lib/roles.ts for who may set it)
  wants_second_walker boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Set when a walker who hasn't signed up is archived (lib/walkers.ts): they
  -- keep their past walks and change log entries, but aren't listed or
  -- assignable, and can't sign up, until a developer brings them back
  archived_at timestamptz,
  CONSTRAINT user_profiles_walker_has_phone CHECK (name IS NULL OR phone IS NOT NULL)
);

-- Tables made before the developer role existed: allow it
ALTER TABLE user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_role_check,
  ADD CONSTRAINT user_profiles_role_check CHECK (role IN ('owner', 'admin', 'developer'));

-- Tables made before walkers could be archived
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS archived_at timestamptz;

-- Everyone, in one list: accounts (banned ones left out) and walkers who
-- haven't signed up (pending). The app reads people through this view.
-- Archived walkers are in it too, since their names show on past walks; leave
-- them out (WHERE NOT archived) wherever people can be picked.
-- (New columns may only be added at the end; for other changes, DROP VIEW
-- first.)
CREATE OR REPLACE VIEW walkers AS
  SELECT u.id, u.name, u."createdAt" AS created_at, false AS pending, p.phone, p.color, p.role,
    p.availability_level, coalesce(p.wants_second_walker, false) AS wants_second_walker, p.archived_at IS NOT NULL AS archived
  FROM neon_auth."user" AS u
  LEFT JOIN user_profiles AS p ON p.user_id = u.id
  WHERE u.banned IS NOT TRUE
  UNION ALL
  SELECT p.user_id, p.name, p.created_at, true, p.phone, p.color, p.role, p.availability_level, p.wants_second_walker, p.archived_at IS NOT NULL
  FROM user_profiles AS p
  WHERE p.name IS NOT NULL;

-- Examples (look up ids with: SELECT id, name, pending FROM walkers;)
--
-- Add a walker who hasn't signed up (the app does this at /walkers/new):
--   INSERT INTO user_profiles (name, phone) VALUES ('Helga', '0612345678');
--
-- Give someone a role ('owner', 'admin' or 'developer'; NULL makes them a walker again):
--   UPDATE user_profiles SET role = 'admin'
--   WHERE user_id = (SELECT id FROM walkers WHERE name = 'Helga');
--
-- Change someone's colour (must be unused, and one of the palette's ids):
--   UPDATE user_profiles SET color = 'navy'
--   WHERE user_id = (SELECT id FROM walkers WHERE name = 'Nina');
