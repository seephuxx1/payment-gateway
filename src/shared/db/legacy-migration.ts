import type { PoolClient } from "pg";
import { API_KEY_PREFIX, LEGACY_MERCHANT } from "@/config/constants";
import { env } from "@/config/env";
import { hashPassword } from "@/shared/security/password";
import { encryptText, randomToken, sha256Hex } from "@/shared/security/crypto";

const LEGACY_SETTING_KEYS = [
  "receiver_bank",
  "receiver_account_no",
  "receiver_account_name",
  "line_session",
  "line_status",
];

interface LegacyLineStatus {
  state?: string;
  message?: string;
  lastPollAt?: number;
  lastDepositAt?: number;
  startedAt?: number;
  build?: string;
}

async function findOrCreateLegacyMerchant(client: PoolClient): Promise<number> {
  const existing = await client.query<{ id: number }>("SELECT id FROM merchants WHERE slug = $1", [
    LEGACY_MERCHANT.slug,
  ]);
  if (existing.rows[0]) return existing.rows[0].id;

  const passwordHash = await hashPassword(env.adminPassword ?? randomToken(24));
  const created = await client.query<{ id: number }>(
    `INSERT INTO merchants (slug, name, email, password_hash, webhook_secret, created_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [
      LEGACY_MERCHANT.slug,
      LEGACY_MERCHANT.name,
      LEGACY_MERCHANT.email,
      passwordHash,
      env.bankWebhookSecret ?? randomToken(32),
      Date.now(),
    ],
  );
  return created.rows[0].id;
}

export async function migrateLegacyData(client: PoolClient): Promise<void> {
  const pending = await client.query<{ orphans: number; legacy_settings: number }>(
    `SELECT
       (SELECT count(*) FROM users WHERE merchant_id IS NULL)
       + (SELECT count(*) FROM deposits WHERE merchant_id IS NULL)
       + (SELECT count(*) FROM bank_events WHERE merchant_id IS NULL)
       + (SELECT count(*) FROM ledger WHERE merchant_id IS NULL) AS orphans,
       (SELECT count(*) FROM settings WHERE key = ANY($1)) AS legacy_settings`,
    [LEGACY_SETTING_KEYS],
  );
  const { orphans, legacy_settings } = pending.rows[0];
  if (Number(orphans) === 0 && Number(legacy_settings) === 0) return;

  await client.query("BEGIN");
  try {
    const merchantId = await findOrCreateLegacyMerchant(client);

    for (const table of ["users", "deposits", "bank_events", "ledger"]) {
      await client.query(`UPDATE ${table} SET merchant_id = $1 WHERE merchant_id IS NULL`, [merchantId]);
    }

    const settings = await client.query<{ key: string; value: string }>(
      "SELECT key, value FROM settings WHERE key = ANY($1)",
      [LEGACY_SETTING_KEYS],
    );
    const values = Object.fromEntries(settings.rows.map((row) => [row.key, row.value]));

    if (values.receiver_bank && values.receiver_account_no && values.receiver_account_name) {
      await client.query(
        `INSERT INTO merchant_receivers (merchant_id, bank, account_no, account_name, updated_at)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (merchant_id) DO NOTHING`,
        [merchantId, values.receiver_bank, values.receiver_account_no, values.receiver_account_name, Date.now()],
      );
    }

    if (values.line_session) {
      let status: LegacyLineStatus = {};
      try {
        status = values.line_status ? (JSON.parse(values.line_status) as LegacyLineStatus) : {};
      } catch {}
      await client.query(
        `INSERT INTO merchant_line_connections
           (merchant_id, session_enc, state, message, last_poll_at, last_deposit_at, started_at, build, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (merchant_id) DO NOTHING`,
        [
          merchantId,
          encryptText(values.line_session),
          ["ok", "auth_error", "error"].includes(status.state ?? "") ? status.state : "ok",
          status.message ?? null,
          status.lastPollAt ?? 0,
          status.lastDepositAt ?? null,
          status.startedAt ?? null,
          status.build ?? null,
          Date.now(),
        ],
      );
    }

    if (env.backendApiKey) {
      await client.query(
        `INSERT INTO merchant_api_keys (merchant_id, label, prefix, key_hash, created_at)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (key_hash) DO NOTHING`,
        [
          merchantId,
          "คีย์เดิม",
          env.backendApiKey.slice(0, API_KEY_PREFIX.length + 4),
          sha256Hex(env.backendApiKey),
          Date.now(),
        ],
      );
    }

    await client.query("DELETE FROM settings WHERE key = ANY($1)", [LEGACY_SETTING_KEYS]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}
