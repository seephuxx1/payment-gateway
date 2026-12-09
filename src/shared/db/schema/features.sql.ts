export const FEATURE_TABLES = `
CREATE TABLE IF NOT EXISTS agents (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name            TEXT   NOT NULL,
  email           TEXT   NOT NULL,
  code            TEXT   NOT NULL UNIQUE,
  commission_bps  INT    NOT NULL DEFAULT 0 CHECK (commission_bps BETWEEN 0 AND 10000),
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS platform_settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

ALTER TABLE merchants ADD COLUMN IF NOT EXISTS agent_id BIGINT REFERENCES agents(id);
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS fee_bps INT NOT NULL DEFAULT 0;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS fee_fixed_satang INT NOT NULL DEFAULT 0;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS min_deposit_satang BIGINT NOT NULL DEFAULT 1000;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS max_deposit_satang BIGINT NOT NULL DEFAULT 5000000;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS withdraw_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS withdraw_fee_bps INT NOT NULL DEFAULT 0;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS withdraw_fee_fixed_satang INT NOT NULL DEFAULT 0;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS min_withdraw_satang BIGINT NOT NULL DEFAULT 10000;
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS max_withdraw_satang BIGINT NOT NULL DEFAULT 5000000;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'merchants_status_check' AND pg_get_constraintdef(oid) LIKE '%pending%'
  ) THEN
    ALTER TABLE merchants DROP CONSTRAINT IF EXISTS merchants_status_check;
    ALTER TABLE merchants ADD CONSTRAINT merchants_status_check
      CHECK (status IN ('pending','active','suspended','rejected'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS merchant_roles (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id  BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name         TEXT   NOT NULL,
  permissions  TEXT[] NOT NULL DEFAULT '{}',
  is_system    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   BIGINT NOT NULL,
  UNIQUE (merchant_id, name)
);

CREATE TABLE IF NOT EXISTS merchant_members (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id    BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  role_id        BIGINT NOT NULL REFERENCES merchant_roles(id),
  email          TEXT   NOT NULL UNIQUE,
  name           TEXT   NOT NULL,
  password_hash  TEXT   NOT NULL,
  is_owner       BOOLEAN NOT NULL DEFAULT FALSE,
  status         TEXT   NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at     BIGINT NOT NULL,
  last_login_at  BIGINT
);
CREATE INDEX IF NOT EXISTS merchant_members_merchant ON merchant_members(merchant_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id  BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  actor_type   TEXT   NOT NULL,
  actor_id     BIGINT,
  actor_name   TEXT   NOT NULL,
  action       TEXT   NOT NULL,
  target_type  TEXT,
  target_id    TEXT,
  summary      TEXT   NOT NULL,
  meta         JSONB,
  created_at   BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_merchant ON audit_logs(merchant_id, id DESC);

CREATE TABLE IF NOT EXISTS receiver_accounts (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id   BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  label         TEXT   NOT NULL,
  bank          TEXT   NOT NULL,
  account_no    TEXT   NOT NULL,
  account_name  TEXT   NOT NULL,
  is_primary    BOOLEAN NOT NULL DEFAULT FALSE,
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    BIGINT NOT NULL,
  updated_at    BIGINT NOT NULL,
  UNIQUE (bank, account_no)
);
CREATE INDEX IF NOT EXISTS receiver_accounts_merchant ON receiver_accounts(merchant_id);

CREATE TABLE IF NOT EXISTS receiver_connections (
  receiver_id      BIGINT PRIMARY KEY REFERENCES receiver_accounts(id) ON DELETE CASCADE,
  merchant_id      BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  session_enc      TEXT   NOT NULL,
  state            TEXT   NOT NULL DEFAULT 'ok' CHECK (state IN ('ok','auth_error','error')),
  message          TEXT,
  last_poll_at     BIGINT NOT NULL DEFAULT 0,
  last_deposit_at  BIGINT,
  started_at       BIGINT,
  build            TEXT,
  updated_at       BIGINT NOT NULL
);

ALTER TABLE deposits ADD COLUMN IF NOT EXISTS receiver_id BIGINT REFERENCES receiver_accounts(id);
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS checkout_token TEXT;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS return_url TEXT;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS platform_fee_satang BIGINT NOT NULL DEFAULT 0;
ALTER TABLE bank_events ADD COLUMN IF NOT EXISTS receiver_id BIGINT REFERENCES receiver_accounts(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at BIGINT;

CREATE TABLE IF NOT EXISTS withdrawals (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id        BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  user_id            BIGINT NOT NULL REFERENCES users(id),
  amount_satang      BIGINT NOT NULL CHECK (amount_satang > 0),
  fee_satang         BIGINT NOT NULL DEFAULT 0,
  net_satang         BIGINT NOT NULL CHECK (net_satang > 0),
  status             TEXT   NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','approved','paid','rejected','cancelled')),
  dest_bank          TEXT   NOT NULL,
  dest_account_no    TEXT   NOT NULL,
  dest_account_name  TEXT   NOT NULL,
  external_ref       TEXT,
  note               TEXT,
  reject_reason      TEXT,
  paid_via           TEXT   CHECK (paid_via IN ('auto','manual')),
  decided_by         TEXT,
  bank_event_id      BIGINT REFERENCES bank_events(id),
  requested_at       BIGINT NOT NULL,
  decided_at         BIGINT,
  paid_at            BIGINT
);
CREATE INDEX IF NOT EXISTS withdrawals_merchant ON withdrawals(merchant_id, id DESC);
CREATE INDEX IF NOT EXISTS withdrawals_user ON withdrawals(user_id);

ALTER TABLE ledger ADD COLUMN IF NOT EXISTS withdrawal_id BIGINT REFERENCES withdrawals(id);
ALTER TABLE ledger ADD COLUMN IF NOT EXISTS note TEXT;
-- Snapshot of the transfer slip, written when a withdrawal is marked paid (back office only).
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS slip JSONB;
ALTER TABLE ledger ADD COLUMN IF NOT EXISTS actor TEXT;

-- Pooled payouts: other customers' deposits can be paid straight to an approved withdrawal's account. A deposit with
-- payout_id set is one such contribution; the withdrawal is done once its contributions add up to net_satang.
ALTER TABLE merchants ADD COLUMN IF NOT EXISTS pooled_payout_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS pooled_at BIGINT;
ALTER TABLE deposits ADD COLUMN IF NOT EXISTS payout_id BIGINT REFERENCES withdrawals(id);
CREATE INDEX IF NOT EXISTS deposits_payout ON deposits(payout_id) WHERE payout_id IS NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'withdrawals_paid_via_check' AND pg_get_constraintdef(oid) LIKE '%pooled%'
  ) THEN
    ALTER TABLE withdrawals DROP CONSTRAINT IF EXISTS withdrawals_paid_via_check;
    ALTER TABLE withdrawals ADD CONSTRAINT withdrawals_paid_via_check CHECK (paid_via IN ('auto','manual','pooled'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id  BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  url          TEXT   NOT NULL,
  description  TEXT,
  events       TEXT[] NOT NULL DEFAULT '{}',
  secret       TEXT   NOT NULL,
  active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   BIGINT NOT NULL,
  updated_at   BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS webhook_endpoints_merchant ON webhook_endpoints(merchant_id);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_id    BIGINT NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  endpoint_id    BIGINT REFERENCES webhook_endpoints(id) ON DELETE SET NULL,
  url            TEXT   NOT NULL,
  secret         TEXT   NOT NULL,
  event          TEXT   NOT NULL,
  ref_type       TEXT,
  ref_id         BIGINT,
  payload        TEXT   NOT NULL,
  state          TEXT   NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent','failed')),
  attempts       INT    NOT NULL DEFAULT 0,
  next_at        BIGINT NOT NULL,
  last_status    INT,
  last_response  TEXT,
  last_error     TEXT,
  created_at     BIGINT NOT NULL,
  delivered_at   BIGINT
);
CREATE INDEX IF NOT EXISTS webhook_deliveries_due ON webhook_deliveries(next_at) WHERE state = 'pending';
CREATE INDEX IF NOT EXISTS webhook_deliveries_merchant ON webhook_deliveries(merchant_id, id DESC);
CREATE INDEX IF NOT EXISTS webhook_deliveries_ref ON webhook_deliveries(ref_type, ref_id);

ALTER TABLE merchant_api_keys ADD COLUMN IF NOT EXISTS scopes TEXT[] NOT NULL DEFAULT ARRAY[
  'users:read','users:write','deposits:read','deposits:write','withdrawals:read','withdrawals:write','bank:ingest'
];

ALTER TABLE users ADD COLUMN IF NOT EXISTS sender_alias TEXT;
-- Newest bank message already handled for this connection. Catch-up after downtime resumes from here, so wiping
-- deposit history can never make old messages be credited again.
ALTER TABLE receiver_connections ADD COLUMN IF NOT EXISTS processed_until BIGINT;
ALTER TABLE bank_events ADD COLUMN IF NOT EXISTS sender_name TEXT;
`;
