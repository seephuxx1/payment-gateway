export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_name      TEXT   NOT NULL,
  last_name       TEXT   NOT NULL,
  bank            TEXT   NOT NULL,
  account_no      TEXT   NOT NULL,
  balance_satang  BIGINT NOT NULL DEFAULT 0 CHECK (balance_satang >= 0),
  created_at      BIGINT NOT NULL,
  UNIQUE (bank, account_no)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users(username);

CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS deposits (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id),
  base_satang    BIGINT NOT NULL,
  amount_satang  BIGINT NOT NULL,
  status         TEXT   NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','paid','expired','cancelled')),
  created_at     BIGINT NOT NULL,
  expires_at     BIGINT NOT NULL,
  paid_at        BIGINT
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'deposits_status_check' AND pg_get_constraintdef(oid) LIKE '%cancelled%'
  ) THEN
    ALTER TABLE deposits DROP CONSTRAINT IF EXISTS deposits_status_check;
    ALTER TABLE deposits ADD CONSTRAINT deposits_status_check
      CHECK (status IN ('pending','paid','expired','cancelled'));
  END IF;
END $$;

ALTER TABLE deposits ADD COLUMN IF NOT EXISTS external_ref TEXT;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS callback_url TEXT;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS callback_state TEXT;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS callback_attempts INT NOT NULL DEFAULT 0;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS callback_next_at BIGINT;
CREATE UNIQUE INDEX IF NOT EXISTS deposits_external_ref_key ON deposits(external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS deposits_callback_due ON deposits(callback_next_at) WHERE callback_state = 'pending';

ALTER TABLE deposits ADD COLUMN IF NOT EXISTS match_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS deposits_pending_slot
  ON deposits(amount_satang, (COALESCE(match_key, ''))) WHERE status = 'pending';
DROP INDEX IF EXISTS deposits_pending_amount;

CREATE TABLE IF NOT EXISTS bank_events (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id       TEXT   NOT NULL UNIQUE,
  kind           TEXT   NOT NULL,
  amount_satang  BIGINT NOT NULL,
  raw_text       TEXT   NOT NULL,
  received_at    BIGINT NOT NULL,
  status         TEXT   NOT NULL CHECK (status IN ('matched','unmatched','ignored')),
  note           TEXT,
  deposit_id     BIGINT REFERENCES deposits(id)
);

CREATE TABLE IF NOT EXISTS ledger (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id),
  delta_satang  BIGINT NOT NULL,
  reason        TEXT   NOT NULL,
  deposit_id    BIGINT REFERENCES deposits(id),
  created_at    BIGINT NOT NULL
);
`;
