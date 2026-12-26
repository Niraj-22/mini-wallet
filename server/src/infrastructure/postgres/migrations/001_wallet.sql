-- Money is whole paise. The checks are a second line of defence behind the domain rules.
CREATE TABLE accounts (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  balance_paise integer NOT NULL CHECK (balance_paise >= 0)
);

CREATE TABLE transfers (
  id           uuid PRIMARY KEY,
  -- Newest first uses this, because timestamps can be equal.
  sequence     bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  from_user_id text NOT NULL REFERENCES accounts (id),
  to_user_id   text NOT NULL REFERENCES accounts (id),
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  created_at   timestamptz NOT NULL,
  CHECK (from_user_id <> to_user_id)
);
CREATE INDEX transfers_sent ON transfers (from_user_id, sequence);
CREATE INDEX transfers_received ON transfers (to_user_id, sequence);

-- Keys are hashed, because clients choose their length and index entries are limited.
CREATE TABLE idempotency_keys (
  key_hash   bytea PRIMARY KEY,
  -- Null only inside the transaction that is still working on the key.
  status     smallint,
  body       text,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO accounts (id, name, balance_paise) VALUES
  ('u1', 'Asha', 100000),
  ('u2', 'Ravi', 100000),
  ('u3', 'Meena', 100000),
  ('u4', 'Kiran', 100000);
