import type { PoolClient } from "pg";
import { OWNER_ROLE_NAME } from "@/config/permissions";
import { seedSystemRoles } from "./system-roles";
import { randomToken } from "@/shared/security/crypto";

async function migrateReceivers(client: PoolClient): Promise<void> {
  const legacy = await client.query<{
    merchant_id: number;
    bank: string;
    account_no: string;
    account_name: string;
    updated_at: number;
  }>("SELECT merchant_id, bank, account_no, account_name, updated_at FROM merchant_receivers");

  for (const row of legacy.rows) {
    const hasPrimary = await client.query("SELECT 1 FROM receiver_accounts WHERE merchant_id = $1 LIMIT 1", [
      row.merchant_id,
    ]);
    if (hasPrimary.rowCount === 0) {
      await client.query(
        `INSERT INTO receiver_accounts
           (merchant_id, label, bank, account_no, account_name, is_primary, active, created_at, updated_at)
         VALUES ($1, 'บัญชีหลัก', $2, $3, $4, TRUE, TRUE, $5, $5)
         ON CONFLICT (bank, account_no) DO NOTHING`,
        [row.merchant_id, row.bank, row.account_no, row.account_name, row.updated_at || Date.now()],
      );
    }
  }
  await client.query("DELETE FROM merchant_receivers");
}

async function migrateConnections(client: PoolClient): Promise<void> {
  const legacy = await client.query<{
    merchant_id: number;
    session_enc: string;
    state: string;
    message: string | null;
    last_poll_at: number;
    last_deposit_at: number | null;
    started_at: number | null;
    build: string | null;
    updated_at: number;
  }>("SELECT * FROM merchant_line_connections");

  for (const row of legacy.rows) {
    const receiver = await client.query<{ id: number }>(
      "SELECT id FROM receiver_accounts WHERE merchant_id = $1 ORDER BY is_primary DESC, id LIMIT 1",
      [row.merchant_id],
    );
    if (receiver.rows[0]) {
      await client.query(
        `INSERT INTO receiver_connections
           (receiver_id, merchant_id, session_enc, state, message, last_poll_at, last_deposit_at, started_at, build, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (receiver_id) DO NOTHING`,
        [
          receiver.rows[0].id,
          row.merchant_id,
          row.session_enc,
          row.state,
          row.message,
          row.last_poll_at,
          row.last_deposit_at,
          row.started_at,
          row.build,
          row.updated_at,
        ],
      );
    }
  }
  await client.query("DELETE FROM merchant_line_connections");
}

async function backfillReceiverIds(client: PoolClient): Promise<void> {
  for (const table of ["deposits", "bank_events"]) {
    await client.query(
      `UPDATE ${table} t SET receiver_id = r.id
       FROM receiver_accounts r
       WHERE t.receiver_id IS NULL AND r.merchant_id = t.merchant_id AND r.is_primary`,
    );
  }
}

async function ensureMembers(client: PoolClient): Promise<void> {
  const merchants = await client.query<{ id: number; name: string; email: string; password_hash: string }>(
    `SELECT m.id, m.name, m.email, m.password_hash FROM merchants m
     WHERE NOT EXISTS (SELECT 1 FROM merchant_members x WHERE x.merchant_id = m.id)`,
  );

  for (const merchant of merchants.rows) {
    const roleIds = await seedSystemRoles(client, merchant.id);
    await client.query(
      `INSERT INTO merchant_members (merchant_id, role_id, email, name, password_hash, is_owner, created_at)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6) ON CONFLICT (email) DO NOTHING`,
      [merchant.id, roleIds.get(OWNER_ROLE_NAME), merchant.email, merchant.name, merchant.password_hash, Date.now()],
    );
  }
}

async function migratePendingCallbacks(client: PoolClient): Promise<void> {
  const pending = await client.query<{
    id: number;
    merchant_id: number;
    user_id: number;
    external_ref: string | null;
    amount_satang: number;
    paid_at: number | null;
    callback_url: string;
  }>(
    `SELECT id, merchant_id, user_id, external_ref, amount_satang, paid_at, callback_url
     FROM deposits WHERE callback_state = 'pending' AND callback_url IS NOT NULL`,
  );

  for (const deposit of pending.rows) {
    const secret = await client.query<{ webhook_secret: string }>(
      "SELECT webhook_secret FROM merchants WHERE id = $1",
      [deposit.merchant_id],
    );
    const baht = `${Math.floor(deposit.amount_satang / 100)}.${String(deposit.amount_satang % 100).padStart(2, "0")}`;
    const payload = JSON.stringify({
      id: `evt_${randomToken(12)}`,
      event: "deposit.paid",
      createdAt: new Date().toISOString(),
      depositId: deposit.id,
      userId: deposit.user_id,
      externalRef: deposit.external_ref,
      amount: baht,
      paidAt: deposit.paid_at ? new Date(deposit.paid_at).toISOString() : null,
    });
    await client.query(
      `INSERT INTO webhook_deliveries
         (merchant_id, url, secret, event, ref_type, ref_id, payload, next_at, created_at)
       VALUES ($1, $2, $3, 'deposit.paid', 'deposit', $4, $5, $6, $6)`,
      [
        deposit.merchant_id,
        deposit.callback_url,
        secret.rows[0]?.webhook_secret ?? "",
        deposit.id,
        payload,
        Date.now(),
      ],
    );
    await client.query("UPDATE deposits SET callback_state = 'sent' WHERE id = $1", [deposit.id]);
  }
}

export async function migrateToFeatures(client: PoolClient): Promise<void> {
  await client.query("BEGIN");
  try {
    await migrateReceivers(client);
    await migrateConnections(client);
    await backfillReceiverIds(client);
    await ensureMembers(client);
    await migratePendingCallbacks(client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}
