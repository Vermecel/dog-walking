-- Personal details we keep next to Neon Auth's own user table: one row per
-- account. Safe to run more than once.
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id uuid PRIMARY KEY REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  -- Only its owner sees this (see app/[lang]/users/[id]). Compact form, as
  -- lib/phone.ts stores it: optional +, then 8 to 15 digits. Required by the
  -- sign-up and profile forms, but empty for accounts made before that.
  phone   text CHECK (phone ~ '^\+?[0-9]{8,15}$'),
  -- Colour in the schedule: an id from lib/user-color-palette.ts. UNIQUE: no
  -- two users share one. Empty only if every palette colour is taken.
  color   text UNIQUE
);

-- Examples (look up ids with: SELECT id, name FROM neon_auth."user";)
--
-- Set someone's phone number:
--   INSERT INTO user_profiles (user_id, phone)
--   VALUES ((SELECT id FROM neon_auth."user" WHERE name = 'Nina'), '0612345678')
--   ON CONFLICT (user_id) DO UPDATE SET phone = EXCLUDED.phone;
--
-- Change someone's colour (must be unused, and one of the palette's ids):
--   UPDATE user_profiles SET color = 'navy'
--   WHERE user_id = (SELECT id FROM neon_auth."user" WHERE name = 'Nina');
