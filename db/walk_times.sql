-- Times of day the dogs need to be walked. The same list applies to every day
-- in the schedule. Safe to run more than once.

CREATE TABLE IF NOT EXISTS walk_times (
  id        serial PRIMARY KEY,
  walk_time time NOT NULL UNIQUE  -- e.g. 07:30
);

-- Sample times: edit or delete these rows as needed
INSERT INTO walk_times (walk_time) VALUES
  ('07:30'),
  ('12:30'),
  ('17:30'),
  ('22:00')
ON CONFLICT (walk_time) DO NOTHING;
