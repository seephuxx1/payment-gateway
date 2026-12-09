export const TENANT_CONSTRAINTS = `
ALTER TABLE users ALTER COLUMN merchant_id SET NOT NULL;
ALTER TABLE deposits ALTER COLUMN merchant_id SET NOT NULL;
ALTER TABLE bank_events ALTER COLUMN merchant_id SET NOT NULL;
ALTER TABLE ledger ALTER COLUMN merchant_id SET NOT NULL;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_bank_account_no_key;
DROP INDEX IF EXISTS users_username_key;
CREATE UNIQUE INDEX IF NOT EXISTS users_merchant_account_key ON users(merchant_id, bank, account_no);
CREATE UNIQUE INDEX IF NOT EXISTS users_merchant_username_key
  ON users(merchant_id, username) WHERE username IS NOT NULL;

DROP INDEX IF EXISTS deposits_external_ref_key;
CREATE UNIQUE INDEX IF NOT EXISTS deposits_merchant_external_ref_key
  ON deposits(merchant_id, external_ref) WHERE external_ref IS NOT NULL;
DROP INDEX IF EXISTS deposits_pending_slot;
DROP INDEX IF EXISTS deposits_pending_amount;
DROP INDEX IF EXISTS deposits_merchant_pending_slot;
-- Pooled contributions (payout_id set) are paid to a customer's account, not a shop receiver, so they are not slots.
DROP INDEX IF EXISTS deposits_receiver_pending_slot;
CREATE UNIQUE INDEX IF NOT EXISTS deposits_receiver_pending_slot
  ON deposits(merchant_id, (COALESCE(receiver_id, 0)), amount_satang, (COALESCE(match_key, '')))
  WHERE status = 'pending' AND payout_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS deposits_checkout_token_key ON deposits(checkout_token) WHERE checkout_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS deposits_merchant_created ON deposits(merchant_id, id DESC);

ALTER TABLE bank_events DROP CONSTRAINT IF EXISTS bank_events_event_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS bank_events_merchant_event_key ON bank_events(merchant_id, event_id);
CREATE INDEX IF NOT EXISTS bank_events_merchant_id ON bank_events(merchant_id, id DESC);
CREATE INDEX IF NOT EXISTS ledger_merchant ON ledger(merchant_id);
`;
