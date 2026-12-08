import { isUniqueViolation, query } from "@/shared/db";
import type { ReceiverAccount } from "../models/receiver.model";
import type { SaveReceiverRequest } from "../requests/save-receiver.request";

interface ReceiverRow {
  id: number;
  merchant_id: number;
  label: string;
  bank: string;
  account_no: string;
  account_name: string;
  is_primary: boolean;
  active: boolean;
}

type Queryable = (text: string, params: unknown[]) => Promise<{ rows: ReceiverRow[] }>;

export type ReceiverError = "account_in_use" | "not_found" | "in_use" | "last_active";

function toReceiverAccount(row: ReceiverRow): ReceiverAccount {
  return {
    id: row.id,
    merchantId: row.merchant_id,
    label: row.label,
    bank: row.bank,
    accountNo: row.account_no,
    accountName: row.account_name,
    isPrimary: row.is_primary,
    active: row.active,
  };
}

export async function readReceiver(
  run: Queryable,
  merchantId: number,
  receiverId?: number | null,
): Promise<ReceiverAccount | null> {
  const { rows } = receiverId
    ? await run("SELECT * FROM receiver_accounts WHERE merchant_id = $1 AND id = $2 AND active", [
        merchantId,
        receiverId,
      ])
    : await run(
        "SELECT * FROM receiver_accounts WHERE merchant_id = $1 AND active ORDER BY is_primary DESC, id LIMIT 1",
        [merchantId],
      );
  return rows[0] ? toReceiverAccount(rows[0]) : null;
}

export async function readReceiverAny(run: Queryable, merchantId: number, receiverId: number) {
  const { rows } = await run("SELECT * FROM receiver_accounts WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    receiverId,
  ]);
  return rows[0] ? toReceiverAccount(rows[0]) : null;
}

const runQuery: Queryable = (text, params) => query<ReceiverRow>(text, params);

export function getReceiverById(merchantId: number, id: number): Promise<ReceiverAccount | null> {
  return readReceiverAny(runQuery, merchantId, id);
}

export async function listReceivers(
  merchantId: number,
  options: { activeOnly?: boolean } = {},
): Promise<ReceiverAccount[]> {
  const { rows } = await query<ReceiverRow>(
    `SELECT * FROM receiver_accounts WHERE merchant_id = $1 ${options.activeOnly ? "AND active" : ""}
     ORDER BY is_primary DESC, id`,
    [merchantId],
  );
  return rows.map(toReceiverAccount);
}

export async function createReceiver(
  merchantId: number,
  input: SaveReceiverRequest,
): Promise<{ ok: true; receiver: ReceiverAccount } | { ok: false; error: ReceiverError }> {
  try {
    const existing = await query("SELECT 1 FROM receiver_accounts WHERE merchant_id = $1 LIMIT 1", [merchantId]);
    const { rows } = await query<ReceiverRow>(
      `INSERT INTO receiver_accounts
         (merchant_id, label, bank, account_no, account_name, is_primary, active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, $7) RETURNING *`,
      [
        merchantId,
        input.label,
        input.bank,
        input.accountNo,
        input.accountName,
        (existing.rowCount ?? 0) === 0,
        Date.now(),
      ],
    );
    return { ok: true, receiver: toReceiverAccount(rows[0]) };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "account_in_use" };
    throw error;
  }
}

export async function updateReceiver(
  merchantId: number,
  id: number,
  input: SaveReceiverRequest,
): Promise<{ ok: true } | { ok: false; error: ReceiverError }> {
  try {
    const result = await query(
      `UPDATE receiver_accounts
       SET label = $3, bank = $4, account_no = $5, account_name = $6, updated_at = $7
       WHERE merchant_id = $1 AND id = $2`,
      [merchantId, id, input.label, input.bank, input.accountNo, input.accountName, Date.now()],
    );
    return (result.rowCount ?? 0) > 0 ? { ok: true } : { ok: false, error: "not_found" };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "account_in_use" };
    throw error;
  }
}

export async function setPrimaryReceiver(merchantId: number, id: number): Promise<boolean> {
  const target = await query("SELECT 1 FROM receiver_accounts WHERE merchant_id = $1 AND id = $2 AND active", [
    merchantId,
    id,
  ]);
  if ((target.rowCount ?? 0) === 0) return false;
  await query("UPDATE receiver_accounts SET is_primary = (id = $2) WHERE merchant_id = $1", [merchantId, id]);
  return true;
}

export async function setReceiverActive(
  merchantId: number,
  id: number,
  active: boolean,
): Promise<{ ok: true } | { ok: false; error: ReceiverError }> {
  if (!active) {
    const others = await query(
      "SELECT 1 FROM receiver_accounts WHERE merchant_id = $1 AND id <> $2 AND active LIMIT 1",
      [merchantId, id],
    );
    if ((others.rowCount ?? 0) === 0) return { ok: false, error: "last_active" };
  }
  const result = await query(
    "UPDATE receiver_accounts SET active = $3, updated_at = $4 WHERE merchant_id = $1 AND id = $2",
    [merchantId, id, active, Date.now()],
  );
  if ((result.rowCount ?? 0) === 0) return { ok: false, error: "not_found" };
  if (!active) {
    await query("UPDATE receiver_accounts SET is_primary = FALSE WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
    await query(
      `UPDATE receiver_accounts SET is_primary = TRUE
       WHERE id = (SELECT id FROM receiver_accounts WHERE merchant_id = $1 AND active ORDER BY id LIMIT 1)
         AND NOT EXISTS (SELECT 1 FROM receiver_accounts WHERE merchant_id = $1 AND is_primary)`,
      [merchantId],
    );
  }
  return { ok: true };
}

export async function deleteReceiver(
  merchantId: number,
  id: number,
): Promise<{ ok: true } | { ok: false; error: ReceiverError }> {
  const used = await query("SELECT 1 FROM deposits WHERE merchant_id = $1 AND receiver_id = $2 LIMIT 1", [
    merchantId,
    id,
  ]);
  if ((used.rowCount ?? 0) > 0) return { ok: false, error: "in_use" };
  const result = await query("DELETE FROM receiver_accounts WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
  return (result.rowCount ?? 0) > 0 ? { ok: true } : { ok: false, error: "not_found" };
}

export async function resolveReceiverForMask(
  merchantId: number,
  mask: string,
): Promise<
  { ok: true; receiver: ReceiverAccount } | { ok: false; error: "receiver_not_found" | "receiver_ambiguous" }
> {
  const visible = mask.replace(/\D/g, "");
  const all = await listReceivers(merchantId, { activeOnly: true });
  const hits = visible.length >= 3 ? all.filter((receiver) => receiver.accountNo.includes(visible)) : [];
  if (hits.length === 1) return { ok: true, receiver: hits[0] };
  return { ok: false, error: hits.length === 0 ? "receiver_not_found" : "receiver_ambiguous" };
}
