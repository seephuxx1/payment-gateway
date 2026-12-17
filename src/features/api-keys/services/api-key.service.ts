import {
  API_KEY_LAST_USED_WRITE_MS,
  API_KEY_PREFIX,
  API_KEY_TEST_PREFIX,
  MAX_API_KEYS_PER_MERCHANT,
} from "@/config/constants";
import { query } from "@/shared/db";
import { randomToken, sha256Hex } from "@/shared/security/crypto";
import { ALL_API_SCOPES } from "../constants/api-scopes";
import type { ApiKeyRow, MerchantRow } from "../../merchants/models/merchant.model";

const KEY_BODY_BYTES = 24;
const PREFIX_DISPLAY_EXTRA = 4;

export type CreateApiKeyResult = { ok: true; key: string; row: ApiKeyRow } | { ok: false; error: "too_many_keys" };

export async function createApiKey(
  merchantId: number,
  label: string,
  scopes: string[] = ALL_API_SCOPES,
  test = false,
  allowedIps: string[] = [],
): Promise<CreateApiKeyResult> {
  const active = await query<{ count: number }>(
    "SELECT count(*) FROM merchant_api_keys WHERE merchant_id = $1 AND revoked_at IS NULL",
    [merchantId],
  );
  if (Number(active.rows[0].count) >= MAX_API_KEYS_PER_MERCHANT) return { ok: false, error: "too_many_keys" };

  const prefix = test ? API_KEY_TEST_PREFIX : API_KEY_PREFIX;
  const key = `${prefix}${randomToken(KEY_BODY_BYTES)}`;
  const { rows } = await query<ApiKeyRow>(
    `INSERT INTO merchant_api_keys (merchant_id, label, prefix, key_hash, created_at, scopes, allowed_ips)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      merchantId,
      label,
      key.slice(0, prefix.length + PREFIX_DISPLAY_EXTRA),
      sha256Hex(key),
      Date.now(),
      scopes,
      allowedIps,
    ],
  );
  return { ok: true, key, row: rows[0] };
}

export async function listApiKeys(merchantId: number): Promise<ApiKeyRow[]> {
  const { rows } = await query<ApiKeyRow>(
    "SELECT * FROM merchant_api_keys WHERE merchant_id = $1 ORDER BY revoked_at IS NOT NULL, id DESC",
    [merchantId],
  );
  return rows;
}

export async function revokeApiKey(merchantId: number, keyId: number): Promise<boolean> {
  const result = await query(
    "UPDATE merchant_api_keys SET revoked_at = $1 WHERE id = $2 AND merchant_id = $3 AND revoked_at IS NULL",
    [Date.now(), keyId, merchantId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function updateApiKeyIps(merchantId: number, keyId: number, allowedIps: string[]): Promise<boolean> {
  const result = await query(
    `UPDATE merchant_api_keys SET allowed_ips = $3, blocked_ip = NULL, blocked_count = 0, blocked_at = NULL
     WHERE id = $2 AND merchant_id = $1 AND revoked_at IS NULL`,
    [merchantId, keyId, allowedIps],
  );
  return (result.rowCount ?? 0) > 0;
}

/** Remembers a refused call so the shop can see which address to add (or which one to be wary of). */
export function recordBlockedCall(keyId: number, ip: string | null): Promise<unknown> {
  return query(
    "UPDATE merchant_api_keys SET blocked_ip = $2, blocked_count = blocked_count + 1, blocked_at = $3 WHERE id = $1",
    [keyId, ip, Date.now()],
  ).catch(() => undefined);
}

export function recordKeyAddress(keyId: number, ip: string | null): Promise<unknown> {
  return query("UPDATE merchant_api_keys SET last_ip = $2 WHERE id = $1 AND last_ip IS DISTINCT FROM $2", [
    keyId,
    ip,
  ]).catch(() => undefined);
}

export interface AuthenticatedKey {
  merchant: MerchantRow;
  keyId: number;
  scopes: string[];
  allowedIps: string[];
}

export async function authenticateApiKey(token: string): Promise<AuthenticatedKey | null> {
  if (token.length < 8 || token.length > 200) return null;
  const { rows } = await query<{
    merchant: MerchantRow;
    key_id: number;
    scopes: string[];
    allowed_ips: string[];
    last_used_at: number | null;
  }>(
    `SELECT to_jsonb(m) AS merchant, k.id AS key_id, k.scopes, k.allowed_ips, k.last_used_at
     FROM merchant_api_keys k JOIN merchants m ON m.id = k.merchant_id
     WHERE k.key_hash = $1 AND k.revoked_at IS NULL`,
    [sha256Hex(token)],
  );
  const row = rows[0];
  if (!row) return null;

  const now = Date.now();
  if (!row.last_used_at || now - row.last_used_at > API_KEY_LAST_USED_WRITE_MS) {
    void query("UPDATE merchant_api_keys SET last_used_at = $1 WHERE id = $2", [now, row.key_id]).catch(() => {});
  }
  return { merchant: row.merchant, keyId: row.key_id, scopes: row.scopes, allowedIps: row.allowed_ips ?? [] };
}
