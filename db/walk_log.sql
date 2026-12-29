-- The change log: who was put on or taken off a walk, when, and by whom. Run
-- user_profiles.sql, walk_times.sql, walk_assignments.sql and
-- availability.sql first. Safe to run more than once.
--
-- Triggers write it, so every change is recorded wherever it comes from: the
-- schedule, weekly walks, unavailability, archiving a walker, or SQL run by
-- hand. What counts is who actually walks: assigning Nina over Helga's weekly
-- walk records Helga off and Nina on; saving only a note records nothing.
--
-- The app says who is making a change with two settings that last for one
-- transaction (lib/db.ts, transactionAs):
--   app.actor   the signed-in user's id
--   app.reason  why, if it isn't simply an edit of the walk (see reason below)
-- Without app.actor (SQL run by hand) an entry has no actor.

CREATE TABLE IF NOT EXISTS walk_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  assigned    boolean     NOT NULL, -- true: put on the walk, false: taken off
  -- The names are kept as they were, for when a person is removed
  person_id   uuid REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE SET NULL,
  person_name text,
  actor_id    uuid REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE SET NULL,
  actor_name  text,
  -- The walk: on one date, or every week on a weekday (1 = Monday ... 7 =
  -- Sunday). The time itself, so that it outlives its walk_times row.
  walk_date   date,
  weekday     smallint CHECK (weekday BETWEEN 1 AND 7),
  walk_time   time NOT NULL,
  -- NULL: the walk itself was changed
  reason      text,
  CONSTRAINT walk_log_date_or_weekday CHECK (num_nonnulls(walk_date, weekday) = 1)
);
ALTER TABLE walk_log
  DROP CONSTRAINT IF EXISTS walk_log_reason_check,
  ADD CONSTRAINT walk_log_reason_check CHECK (
    reason IN ('unavailable', 'available_again', 'walker_archived', 'walker_removed', 'walk_time_removed')
  );
CREATE INDEX IF NOT EXISTS walk_log_person_id ON walk_log (person_id);
CREATE INDEX IF NOT EXISTS walk_log_actor_id ON walk_log (actor_id);

-- Someone's name: a walker's own, or their account's
CREATE OR REPLACE FUNCTION person_name(who uuid)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    (SELECT p.name FROM user_profiles AS p WHERE p.user_id = who),
    (SELECT u.name FROM neon_auth."user" AS u WHERE u.id = who)
  )
$$;

-- Adds one entry. Give either a date or a weekday.
CREATE OR REPLACE FUNCTION log_walk_change(
  is_assigned boolean, who uuid, on_date date, on_weekday integer, time_id integer, why text
) RETURNS void LANGUAGE sql AS $$
  INSERT INTO walk_log (assigned, person_id, person_name, actor_id, actor_name, walk_date, weekday, walk_time, reason)
  SELECT is_assigned, who, person_name(who),
    (SELECT p.user_id FROM user_profiles AS p WHERE p.user_id = a.id), person_name(a.id),
    on_date, on_weekday, t.walk_time, why
  FROM walk_times AS t, (SELECT NULLIF(current_setting('app.actor', true), '')::uuid AS id) AS a
  WHERE t.id = time_id
$$;

-- Whether this update only follows someone's id changing, when a walker signs
-- up (claimWalker): the old id is gone, but it's the same person
CREATE OR REPLACE FUNCTION is_id_change(old_id uuid, new_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT old_id IS NOT NULL AND new_id IS NOT NULL AND old_id <> new_id
    AND NOT EXISTS (SELECT 1 FROM user_profiles AS p WHERE p.user_id = old_id)
$$;

-- 1. Walks on a date. Without a row the weekly walkers walk, so they are who
-- walked before an insert, and who walks after a delete.
CREATE OR REPLACE FUNCTION log_walk_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  walk record;
  people_before uuid[];
  people_after uuid[];
  who uuid;
  why text := NULLIF(current_setting('app.reason', true), '');
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF is_id_change(OLD.user_id, NEW.user_id) OR is_id_change(OLD.second_user_id, NEW.second_user_id) THEN
      RETURN NULL;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    walk := NEW;
    people_before := recurring_walkers(NEW.walk_date, NEW.walk_time_id);
  ELSE
    walk := OLD;
    people_before := array_remove(ARRAY[OLD.user_id, OLD.second_user_id], NULL);
  END IF;
  IF TG_OP = 'DELETE' THEN
    people_after := recurring_walkers(OLD.walk_date, OLD.walk_time_id);
  ELSE
    people_after := array_remove(ARRAY[NEW.user_id, NEW.second_user_id], NULL);
  END IF;

  FOREACH who IN ARRAY people_before LOOP
    IF who <> ALL (people_after) THEN
      PERFORM log_walk_change(false, who, walk.walk_date, NULL, walk.walk_time_id, why);
    END IF;
  END LOOP;
  FOREACH who IN ARRAY people_after LOOP
    IF who <> ALL (people_before) THEN
      PERFORM log_walk_change(true, who, walk.walk_date, NULL, walk.walk_time_id, why);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER walk_log_assignment
  AFTER INSERT OR DELETE OR UPDATE OF user_id, second_user_id ON walk_assignments
  FOR EACH ROW EXECUTE FUNCTION log_walk_assignment();

-- 2. Weekly walks: one entry for the weekly walk, not one per date
CREATE OR REPLACE FUNCTION log_weekly_walk() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  why text := NULLIF(current_setting('app.reason', true), '');
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id = OLD.user_id OR is_id_change(OLD.user_id, NEW.user_id) THEN
      RETURN NULL;
    END IF;
  END IF;
  IF TG_OP <> 'INSERT' THEN
    PERFORM log_walk_change(false, OLD.user_id, NULL, OLD.weekday, OLD.walk_time_id, why);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM log_walk_change(true, NEW.user_id, NULL, NEW.weekday, NEW.walk_time_id, why);
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER walk_log_weekly
  AFTER INSERT OR DELETE OR UPDATE OF user_id ON recurring_walks
  FOR EACH ROW EXECUTE FUNCTION log_weekly_walk();

-- 3. Unavailable dates: weekly walkers skip those walks, and get them back
-- when the date is removed. (Walks assigned for a date are taken off
-- separately, by lib/availability.ts, which 1. records.)
CREATE OR REPLACE FUNCTION log_unavailable_date() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  slot record;
BEGIN
  IF TG_OP = 'INSERT' THEN slot := NEW; ELSE slot := OLD; END IF;
  IF EXISTS (
    SELECT 1 FROM recurring_walks AS r
    WHERE r.user_id = slot.user_id AND r.walk_time_id = slot.walk_time_id
      AND r.weekday = EXTRACT(ISODOW FROM slot.walk_date)
  ) AND NOT EXISTS (
    -- They already skip it every week
    SELECT 1 FROM recurring_unavailability AS r
    WHERE r.user_id = slot.user_id AND r.walk_time_id = slot.walk_time_id
      AND r.weekday = EXTRACT(ISODOW FROM slot.walk_date)
  ) AND NOT EXISTS (
    -- The weekly walk doesn't apply on this date
    SELECT 1 FROM walk_assignments AS a
    WHERE a.walk_date = slot.walk_date AND a.walk_time_id = slot.walk_time_id
  ) THEN
    PERFORM log_walk_change(TG_OP = 'DELETE', slot.user_id, slot.walk_date, NULL, slot.walk_time_id,
      CASE TG_OP WHEN 'INSERT' THEN 'unavailable' ELSE 'available_again' END);
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER walk_log_unavailable_date
  AFTER INSERT OR DELETE ON unavailable_dates
  FOR EACH ROW EXECUTE FUNCTION log_unavailable_date();

-- 4. Weekly unavailability: stops someone's weekly walk at that time, if any
CREATE OR REPLACE FUNCTION log_weekly_unavailability() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  slot record;
BEGIN
  IF TG_OP = 'INSERT' THEN slot := NEW; ELSE slot := OLD; END IF;
  IF EXISTS (
    SELECT 1 FROM recurring_walks AS r
    WHERE r.user_id = slot.user_id AND r.walk_time_id = slot.walk_time_id AND r.weekday = slot.weekday
  ) THEN
    PERFORM log_walk_change(TG_OP = 'DELETE', slot.user_id, NULL, slot.weekday, slot.walk_time_id,
      CASE TG_OP WHEN 'INSERT' THEN 'unavailable' ELSE 'available_again' END);
  END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER walk_log_weekly_unavailability
  AFTER INSERT OR DELETE ON recurring_unavailability
  FOR EACH ROW EXECUTE FUNCTION log_weekly_unavailability();

-- 5. Removing a person or a walk time (by hand; the app only archives people,
-- see lib/walkers.ts) also removes their walks. Do that just
-- before, while the name and time can still be recorded. Where the person had
-- a second walker, that person keeps the walk.
CREATE OR REPLACE FUNCTION remove_walks_of_person() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  outer_reason text := COALESCE(current_setting('app.reason', true), '');
BEGIN
  PERFORM set_config('app.reason', 'walker_removed', true);
  DELETE FROM recurring_walks WHERE user_id = OLD.user_id;
  UPDATE walk_assignments SET user_id = second_user_id, second_user_id = NULL
    WHERE user_id = OLD.user_id AND second_user_id IS NOT NULL;
  UPDATE walk_assignments SET second_user_id = NULL WHERE second_user_id = OLD.user_id;
  DELETE FROM walk_assignments WHERE user_id = OLD.user_id;
  PERFORM set_config('app.reason', outer_reason, true);
  RETURN OLD;
END $$;

CREATE OR REPLACE TRIGGER walk_log_person_removed
  BEFORE DELETE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION remove_walks_of_person();

CREATE OR REPLACE FUNCTION remove_walks_at_time() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  outer_reason text := COALESCE(current_setting('app.reason', true), '');
BEGIN
  PERFORM set_config('app.reason', 'walk_time_removed', true);
  DELETE FROM recurring_walks WHERE walk_time_id = OLD.id;
  DELETE FROM walk_assignments WHERE walk_time_id = OLD.id;
  PERFORM set_config('app.reason', outer_reason, true);
  RETURN OLD;
END $$;

CREATE OR REPLACE TRIGGER walk_log_time_removed
  BEFORE DELETE ON walk_times
  FOR EACH ROW EXECUTE FUNCTION remove_walks_at_time();

-- Examples
--
-- The latest changes:
--   SELECT * FROM walk_log ORDER BY id DESC LIMIT 20;
--
-- Changing a walk by hand, with your name on it:
--   BEGIN;
--   SELECT set_config('app.actor', (SELECT id::text FROM walkers WHERE name = 'Nina'), true);
--   DELETE FROM walk_assignments WHERE walk_date = '2026-12-18';
--   COMMIT;
