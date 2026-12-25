-- The dogs, and their bowel movements per walk (see lib/bowel-movements.ts).
-- Run walk_times.sql and user_profiles.sql first. Safe to run more than once.

CREATE TABLE IF NOT EXISTS dogs (
  id         serial PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO dogs (name) VALUES ('Emma'), ('Nicky') ON CONFLICT (name) DO NOTHING;

-- What one dog did on one walk (a date plus a walk time). Each column counts
-- how often: 2 soft = soft stool twice. urine is used as on/off (0 or 1) for
-- now, but stored as a number like the rest. No row: nothing entered yet.
CREATE TABLE IF NOT EXISTS bowel_movements (
  walk_date    date     NOT NULL,
  walk_time_id integer  NOT NULL REFERENCES walk_times (id) ON DELETE CASCADE,
  dog_id       integer  NOT NULL REFERENCES dogs (id) ON DELETE CASCADE,
  solid        smallint NOT NULL DEFAULT 0 CHECK (solid >= 0),
  soft         smallint NOT NULL DEFAULT 0 CHECK (soft >= 0),
  diarrhoea    smallint NOT NULL DEFAULT 0 CHECK (diarrhoea >= 0),
  constipation smallint NOT NULL DEFAULT 0 CHECK (constipation >= 0),
  urine        smallint NOT NULL DEFAULT 0 CHECK (urine >= 0),
  -- Who last changed it, and when
  updated_by   uuid REFERENCES user_profiles (user_id) ON UPDATE CASCADE ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (walk_date, walk_time_id, dog_id)
);

-- Examples
--
-- Add a dog:
--   INSERT INTO dogs (name) VALUES ('Bobby');
--
-- What the dogs did this week:
--   SELECT b.walk_date, t.walk_time, d.name, b.solid, b.soft, b.diarrhoea, b.constipation, b.urine
--   FROM bowel_movements b JOIN dogs d ON d.id = b.dog_id JOIN walk_times t ON t.id = b.walk_time_id
--   WHERE b.walk_date BETWEEN current_date - 6 AND current_date
--   ORDER BY b.walk_date, t.walk_time, d.name;
