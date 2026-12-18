-- Personal details we keep next to Neon Auth's own user table: one row per
-- account. Only the account's owner sees these (see app/[lang]/users/[id]).
CREATE TABLE IF NOT EXISTS user_profiles (
  user_id uuid PRIMARY KEY REFERENCES neon_auth."user" (id) ON DELETE CASCADE,
  -- Compact form, as lib/phone.ts stores it: optional +, then 8 to 15 digits
  phone   text NOT NULL CHECK (phone ~ '^\+?[0-9]{8,15}$')
);

-- Example: set someone's number
--   INSERT INTO user_profiles (user_id, phone)
--   VALUES ((SELECT id FROM neon_auth."user" WHERE name = 'Nina'), '0612345678')
--   ON CONFLICT (user_id) DO UPDATE SET phone = EXCLUDED.phone;
