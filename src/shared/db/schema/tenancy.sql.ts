export const TENANCY_TABLES = `
CREATE TABLE IF NOT EXISTS merchants (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug            TEXT   NOT NULL UNIQUE,
  name            TEXT   NOT NULL,
  email           TEXT   NOT NULL UNIQUE,
  password_hash   TEXT   NOT NULL,
  webhook_secret  TEXT   NOT NULL,
  status          TEXT   NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','suspended','rejected')),
  created_at      BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS merchant_api_keys (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id   BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  label         TEXT   NOT NULL,
  prefix        TEXT   NOT NULL,
  key_hash      TEXT   NOT NULL UNIQUE,
  created_at    BIGINT NOT NULL,
  last_used_at  BIGINT,
  revoked_at    BIGINT
);
CREATE INDEX IF NOT EXISTS merchant_api_keys_merchant ON merchant_api_keys(merchant_id);

CREATE TABLE IF NOT EXISTS merchant_receivers (
  merchant_id   BIGINT PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
  bank          TEXT   NOT NULL,
  account_no    TEXT   NOT NULL,
  account_name  TEXT   NOT NULL,
  updated_at    BIGINT NOT NULL,
  UNIQUE (bank, account_no)
);

CREATE TABLE IF NOT EXISTS merchant_line_connections (
  merchant_id      BIGINT PRIMARY KEY REFERENCES merchants(id) ON DELETE CASCADE,
  session_enc      TEXT   NOT NULL,
  state            TEXT   NOT NULL DEFAULT 'ok' CHECK (state IN ('ok','auth_error','error')),
  message          TEXT,
  last_poll_at     BIGINT NOT NULL DEFAULT 0,
  last_deposit_at  BIGINT,
  started_at       BIGINT,
  build            TEXT,
  updated_at       BIGINT NOT NULL
);
`;
