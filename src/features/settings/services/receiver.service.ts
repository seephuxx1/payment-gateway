import { isUniqueViolation, query } from "@/shared/db";
import type { Receiver } from "../models/receiver.model";
import type { SaveReceiverRequest } from "../requests/save-receiver.request";

type Queryable = (
  text: string,
  params: unknown[],
) => Promise<{ rows: { bank: string; account_no: string; account_name: string }[] }>;

export type SaveReceiverResult = { ok: true } | { ok: false; error: "account_in_use" };

export async function readReceiver(run: Queryable, merchantId: number): Promise<Receiver | null> {
  const { rows } = await run("SELECT bank, account_no, account_name FROM merchant_receivers WHERE merchant_id = $1", [
    merchantId,
  ]);
  const row = rows[0];
  return row ? { bank: row.bank, accountNo: row.account_no, accountName: row.account_name } : null;
}

export function getReceiver(merchantId: number): Promise<Receiver | null> {
  return readReceiver(
    (text, params) => query<{ bank: string; account_no: string; account_name: string }>(text, params),
    merchantId,
  );
}

export async function saveReceiver(merchantId: number, receiver: SaveReceiverRequest): Promise<SaveReceiverResult> {
  try {
    await query(
      `INSERT INTO merchant_receivers (merchant_id, bank, account_no, account_name, updated_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (merchant_id) DO UPDATE
         SET bank = EXCLUDED.bank, account_no = EXCLUDED.account_no,
             account_name = EXCLUDED.account_name, updated_at = EXCLUDED.updated_at`,
      [merchantId, receiver.bank, receiver.accountNo, receiver.accountName, Date.now()],
    );
    return { ok: true };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "account_in_use" };
    throw error;
  }
}
