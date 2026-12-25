-- When people walk every week, and when they can't walk. Run user_profiles.sql,
-- walk_times.sql and walk_assignments.sql first. Safe to run more than once.
--
-- Who walks a slot (a date plus a walk time), see effective_schedule() below:
--   1. A walk_assignments row for that date, if there is one. Its user_id may
--      be NULL: "nobody this time", which overrides a weekly walk.
--   2. Otherwise the slot's weekly walkers (recurring_walks), up to two, who
--      can walk that day (not in recurring_unavailability or
--      unavailable_dates). If the first can't, the second walks it alone.
--
-- Weekly unavailability means "usually can't": someone can still be assigned
-- a walk at such a time (walk_assignments), e.g. when they can after all.
-- Unavailable dates can't be overridden that way.
--   3. Otherwise nobody.
--
-- Weekdays are ISO numbers: 1 = Monday ... 7 = Sunday. Every user_id is an
-- account or a walker who hasn't signed up (user_profiles.sql). ON UPDATE
-- CASCADE moves a walker's rows to their account when they sign up.

-- 1. Someone walks this slot every week (e.g. Helga, Tuesdays at 09:00). Up
--    to two people per weekly slot: position 1 is the first walker, 2 the
--    second.
CREATE TABLE IF NOT EXISTS recurring_walks (
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  walk_time_id integer  NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  user_id      uuid     NOT NULL REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE CASCADE,
  position     smallint NOT NULL DEFAULT 1 CHECK (position IN (1, 2)),
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (weekday, walk_time_id, position),
  CONSTRAINT recurring_walks_one_per_person UNIQUE (weekday, walk_time_id, user_id)
);

-- Tables made when a weekly slot had one person: allow a second
ALTER TABLE recurring_walks ADD COLUMN IF NOT EXISTS position smallint NOT NULL DEFAULT 1 CHECK (position IN (1, 2));
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recurring_walks_one_per_person') THEN
    ALTER TABLE recurring_walks DROP CONSTRAINT recurring_walks_pkey;
    ALTER TABLE recurring_walks ADD PRIMARY KEY (weekday, walk_time_id, position);
    ALTER TABLE recurring_walks ADD CONSTRAINT recurring_walks_one_per_person UNIQUE (weekday, walk_time_id, user_id);
  END IF;
END $$;

-- 2. Someone usually can't walk this slot (e.g. Nina, Sundays at 15:00)
CREATE TABLE IF NOT EXISTS recurring_unavailability (
  id           serial   PRIMARY KEY,
  user_id      uuid     NOT NULL REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE CASCADE,
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  walk_time_id integer  NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  UNIQUE (user_id, weekday, walk_time_id)
);

-- (Exceptions to these used to be a table; assigning the walk replaces them)
DROP TABLE IF EXISTS unavailability_exceptions;

-- 3. Someone can't walk this one slot (e.g. Joaquin, 25 December at 20:00)
CREATE TABLE IF NOT EXISTS unavailable_dates (
  user_id      uuid    NOT NULL REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE CASCADE,
  walk_date    date    NOT NULL,
  walk_time_id integer NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, walk_date, walk_time_id)
);

-- A walk_assignments row with no user: nobody walks that day, even if the
-- slot has a weekly walker
ALTER TABLE walk_assignments ALTER COLUMN user_id DROP NOT NULL;

-- Whether someone can't (or usually can't) walk a slot. Weekly walks skip
-- such people; assigning them is still allowed unless it's an unavailable date.
CREATE OR REPLACE FUNCTION is_unavailable(who uuid, day date, walk_time integer)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM unavailable_dates AS u
    WHERE u.user_id = who AND u.walk_date = day AND u.walk_time_id = walk_time
  ) OR EXISTS (
    SELECT 1 FROM recurring_unavailability AS r
    WHERE r.user_id = who AND r.weekday = EXTRACT(ISODOW FROM day) AND r.walk_time_id = walk_time
  )
$$;

-- The slot's weekly walkers who can walk that day, first walker first
-- (empty if none)
CREATE OR REPLACE FUNCTION recurring_walkers(day date, walk_time integer)
RETURNS uuid[] LANGUAGE sql STABLE AS $$
  SELECT COALESCE(array_agg(r.user_id ORDER BY r.position), '{}') FROM recurring_walks AS r
  WHERE r.weekday = EXTRACT(ISODOW FROM day) AND r.walk_time_id = walk_time
    AND NOT is_unavailable(r.user_id, day, walk_time)
$$;

-- The slot's (first) weekly walker that day; NULL if none can walk
CREATE OR REPLACE FUNCTION recurring_walker(day date, walk_time integer)
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT (recurring_walkers(day, walk_time))[1]
$$;

-- The slot's second weekly walker that day; NULL unless both can walk
CREATE OR REPLACE FUNCTION recurring_second_walker(day date, walk_time integer)
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT (recurring_walkers(day, walk_time))[2]
$$;

-- Every slot from first_day to last_day (both included) and who walks it.
-- user_id is NULL when nobody does; weekly says the walkers come from
-- recurring_walks rather than a walk_assignments row.
DROP FUNCTION IF EXISTS effective_schedule(date, date); -- its columns changed
CREATE FUNCTION effective_schedule(first_day date, last_day date)
RETURNS TABLE (walk_date date, walk_time_id integer, user_id uuid, second_user_id uuid, note text, weekly boolean)
LANGUAGE sql STABLE AS $$
  SELECT
    g.day,
    t.id,
    CASE WHEN a.walk_date IS NULL THEN recurring_walker(g.day, t.id) ELSE a.user_id END,
    CASE WHEN a.walk_date IS NULL THEN recurring_second_walker(g.day, t.id) ELSE a.second_user_id END,
    a.note,
    a.walk_date IS NULL
  FROM (SELECT generate_series(first_day, last_day, interval '1 day')::date AS day) AS g
  CROSS JOIN walk_times AS t
  LEFT JOIN walk_assignments AS a ON a.walk_date = g.day AND a.walk_time_id = t.id
$$;

-- Examples
--
-- Helga walks every Tuesday at 09:00, and Sam with her:
--   INSERT INTO recurring_walks (weekday, walk_time_id, user_id, position)
--   SELECT 2, t.id, w.id, CASE w.name WHEN 'Helga' THEN 1 ELSE 2 END
--   FROM walk_times t, walkers w
--   WHERE t.walk_time = '09:00' AND w.name IN ('Helga', 'Sam');
--
-- Nina usually can't walk on Sundays at 15:00:
--   INSERT INTO recurring_unavailability (user_id, weekday, walk_time_id)
--   SELECT w.id, 7, t.id FROM walk_times t, walkers w
--   WHERE t.walk_time = '15:00' AND w.name = 'Nina';
--
-- Joaquin can't walk on 25 December at 20:00:
--   INSERT INTO unavailable_dates (user_id, walk_date, walk_time_id)
--   SELECT w.id, '2026-12-25', t.id FROM walk_times t, walkers w
--   WHERE t.walk_time = '20:00' AND w.name = 'Joaquin';
--
-- Who walks what this week:
--   SELECT * FROM effective_schedule(current_date, current_date + 6);
