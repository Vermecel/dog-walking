-- When people walk every week, and when they can't walk. Run user_profiles.sql,
-- walk_times.sql and walk_assignments.sql first. Safe to run more than once.
--
-- Who walks a slot (a date plus a walk time), see effective_schedule() below:
--   1. A walk_assignments row for that date, if there is one. Its user_id may
--      be NULL: "nobody this time", which overrides a weekly walk.
--   2. Otherwise the slot's weekly walker (recurring_walks), unless they can't
--      walk that day (recurring_unavailability or unavailable_dates).
--   3. Otherwise nobody.
--
-- Weekdays are ISO numbers: 1 = Monday ... 7 = Sunday. Every user_id is an
-- account or a walker who hasn't signed up (user_profiles.sql). ON UPDATE
-- CASCADE moves a walker's rows to their account when they sign up.

-- 1. Someone walks this slot every week (e.g. Helga, Tuesdays at 09:00). One
--    person per weekly slot.
CREATE TABLE IF NOT EXISTS recurring_walks (
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  walk_time_id integer  NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  user_id      uuid     NOT NULL REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (weekday, walk_time_id)
);

-- 2. Someone can't walk this slot any week (e.g. Nina, Sundays at 15:00)...
CREATE TABLE IF NOT EXISTS recurring_unavailability (
  id           serial   PRIMARY KEY,
  user_id      uuid     NOT NULL REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE CASCADE,
  weekday      smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  walk_time_id integer  NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  UNIQUE (user_id, weekday, walk_time_id)
);

--    ...except on these dates, when they can after all. Removing the rule
--    removes its exceptions.
CREATE TABLE IF NOT EXISTS unavailability_exceptions (
  rule_id   integer NOT NULL REFERENCES recurring_unavailability (id) ON DELETE CASCADE,
  walk_date date    NOT NULL,
  PRIMARY KEY (rule_id, walk_date)
);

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

-- Whether someone can't walk a slot
CREATE OR REPLACE FUNCTION is_unavailable(who uuid, day date, walk_time integer)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM unavailable_dates AS u
    WHERE u.user_id = who AND u.walk_date = day AND u.walk_time_id = walk_time
  ) OR EXISTS (
    SELECT 1 FROM recurring_unavailability AS r
    WHERE r.user_id = who AND r.weekday = EXTRACT(ISODOW FROM day) AND r.walk_time_id = walk_time
      AND NOT EXISTS (SELECT 1 FROM unavailability_exceptions AS e WHERE e.rule_id = r.id AND e.walk_date = day)
  )
$$;

-- The slot's weekly walker, if they can walk that day; NULL otherwise
CREATE OR REPLACE FUNCTION recurring_walker(day date, walk_time integer)
RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT r.user_id FROM recurring_walks AS r
  WHERE r.weekday = EXTRACT(ISODOW FROM day) AND r.walk_time_id = walk_time
    AND NOT is_unavailable(r.user_id, day, walk_time)
$$;

-- Every slot from first_day to last_day (both included) and who walks it.
-- user_id is NULL when nobody does; weekly says it comes from recurring_walks
-- rather than a walk_assignments row (which is also the only place a second
-- walker can be set).
DROP FUNCTION IF EXISTS effective_schedule(date, date); -- its columns changed
CREATE FUNCTION effective_schedule(first_day date, last_day date)
RETURNS TABLE (walk_date date, walk_time_id integer, user_id uuid, second_user_id uuid, note text, weekly boolean)
LANGUAGE sql STABLE AS $$
  SELECT
    g.day,
    t.id,
    CASE WHEN a.walk_date IS NULL THEN recurring_walker(g.day, t.id) ELSE a.user_id END,
    a.second_user_id,
    a.note,
    a.walk_date IS NULL
  FROM (SELECT generate_series(first_day, last_day, interval '1 day')::date AS day) AS g
  CROSS JOIN walk_times AS t
  LEFT JOIN walk_assignments AS a ON a.walk_date = g.day AND a.walk_time_id = t.id
$$;

-- Examples
--
-- Helga walks every Tuesday at 09:00:
--   INSERT INTO recurring_walks (weekday, walk_time_id, user_id)
--   SELECT 2, t.id, w.id FROM walk_times t, walkers w
--   WHERE t.walk_time = '09:00' AND w.name = 'Helga';
--
-- Nina can't walk on Sundays at 15:00, except on 27 December:
--   INSERT INTO recurring_unavailability (user_id, weekday, walk_time_id)
--   SELECT w.id, 7, t.id FROM walk_times t, walkers w
--   WHERE t.walk_time = '15:00' AND w.name = 'Nina' RETURNING id;
--   INSERT INTO unavailability_exceptions (rule_id, walk_date) VALUES (<id>, '2026-12-27');
--
-- Joaquin can't walk on 25 December at 20:00:
--   INSERT INTO unavailable_dates (user_id, walk_date, walk_time_id)
--   SELECT w.id, '2026-12-25', t.id FROM walk_times t, walkers w
--   WHERE t.walk_time = '20:00' AND w.name = 'Joaquin';
--
-- Who walks what this week:
--   SELECT * FROM effective_schedule(current_date, current_date + 6);
