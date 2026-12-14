import { createHash } from "node:crypto";
import { MONEY_LOCK_ID } from "@/config/constants";
import { recordAudit, type AuditActor } from "@/features/audit";
import { emitDepositPaid } from "@/features/webhooks";
import { query, transaction } from "@/shared/db";
import { computeFee } from "@/shared/utils/fee";
import { formatSatang } from "@/shared/utils/money";
import { referenceOf, SLIP_MATCH_KEY } from "../constants/deposit-display";
import type { DepositRow } from "../models/deposit.model";

/**
 * A customer paid from some other account and sent the slip to the shop by chat (LINE). Staff keep the slip image,
 * pick the customer and enter the amount from it; the credit is added at once and shows up as a normal paid deposit.
 */

export const MAX_SLIP_BYTES = 6 * 1024 * 1024;
export const MAX_SLIP_CREDIT_SATANG = 1_000_000_000;

export type SlipMime = "image/png" | "image/jpeg" | "image/webp";

/** Looks at the file's own bytes, never at its name or the type the browser claims. */
export function detectImageType(bytes: Uint8Array): SlipMime | null {
  const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (startsWith(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (
    startsWith(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export type SlipCreditError =
  "not_found" | "customer_blocked" | "invalid_amount" | "invalid_image" | "too_large" | "duplicate_slip";

export type SlipCreditResult =
  | { ok: true; deposit: DepositRow; balanceSatang: number }
  | { ok: false; error: SlipCreditError; existingDepositId?: number };

export function creditFromSlip(input: {
  merchantId: number;
  userId: number;
  amountSatang: number;
  image: Uint8Array;
  note: string | null;
  actor: AuditActor;
}): Promise<SlipCreditResult> {
  const { merchantId, userId, amountSatang, image, actor } = input;
  if (!Number.isInteger(amountSatang) || amountSatang <= 0 || amountSatang > MAX_SLIP_CREDIT_SATANG) {
    return Promise.resolve({ ok: false, error: "invalid_amount" });
  }
  if (image.byteLength > MAX_SLIP_BYTES) return Promise.resolve({ ok: false, error: "too_large" });
  const mime = detectImageType(image);
  if (!mime) return Promise.resolve({ ok: false, error: "invalid_image" });
  const hash = createHash("sha256").update(image).digest("hex");
  const note = input.note?.trim().slice(0, 120) || null;

  return transaction(async (client): Promise<SlipCreditResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, merchantId]);

    // The same picture must never add credit twice.
    const same = await client.query<{ deposit_id: number }>(
      "SELECT deposit_id FROM deposit_slips WHERE merchant_id = $1 AND sha256 = $2",
      [merchantId, hash],
    );
    if (same.rows[0]) return { ok: false, error: "duplicate_slip", existingDepositId: Number(same.rows[0].deposit_id) };

    const found = await client.query<{
      first_name: string;
      last_name: string;
      blocked_at: number | null;
      fee_bps: number;
      fee_fixed_satang: number;
    }>(
      `SELECT u.first_name, u.last_name, u.blocked_at, m.fee_bps, m.fee_fixed_satang
       FROM users u JOIN merchants m ON m.id = u.merchant_id
       WHERE u.id = $1 AND u.merchant_id = $2 FOR UPDATE OF u`,
      [userId, merchantId],
    );
    const user = found.rows[0];
    if (!user) return { ok: false, error: "not_found" };
    if (user.blocked_at) return { ok: false, error: "customer_blocked" };

    const now = Date.now();
    const fee = computeFee(amountSatang, user.fee_bps, user.fee_fixed_satang);
    const created = await client.query<DepositRow>(
      `INSERT INTO deposits
         (merchant_id, user_id, base_satang, amount_satang, status, created_at, expires_at, paid_at, match_key,
          platform_fee_satang)
       VALUES ($1, $2, $3, $3, 'paid', $4::bigint, $4::bigint, $4::bigint, $5, $6) RETURNING *`,
      [merchantId, userId, amountSatang, now, SLIP_MATCH_KEY, fee],
    );
    const deposit = created.rows[0];
    await client.query(
      `INSERT INTO deposit_slips (deposit_id, merchant_id, mime, image, sha256, note, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [deposit.id, merchantId, mime, Buffer.from(image), hash, note, now],
    );
    const updated = await client.query<{ balance_satang: number }>(
      "UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2 RETURNING balance_satang",
      [amountSatang, userId],
    );
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, deposit_id, note, actor, created_at)
       VALUES ($1, $2, $3, 'deposit', $4, $5, $6, $7)`,
      [merchantId, userId, amountSatang, deposit.id, note ? `เติมจากสลิป · ${note}` : "เติมจากสลิป", actor.name, now],
    );
    void recordAudit({
      merchantId,
      actor,
      action: "deposit.slip_credit",
      summary: `เติมเครดิตจากสลิป ${referenceOf(deposit.id)} ให้ ${user.first_name} ${user.last_name} ฿${formatSatang(amountSatang)}`,
      targetType: "deposit",
      targetId: deposit.id,
    });
    void emitDepositPaid(merchantId, deposit.id).catch(() => undefined);
    return { ok: true, deposit, balanceSatang: Number(updated.rows[0].balance_satang) };
  });
}

export interface SlipImage {
  mime: SlipMime;
  image: Buffer;
}

export async function getSlipImage(merchantId: number, depositId: number): Promise<SlipImage | null> {
  const { rows } = await query<SlipImage>(
    "SELECT mime, image FROM deposit_slips WHERE merchant_id = $1 AND deposit_id = $2",
    [merchantId, depositId],
  );
  return rows[0] ?? null;
}

export async function getSlipNote(merchantId: number, depositId: number): Promise<string | null | undefined> {
  const { rows } = await query<{ note: string | null }>(
    "SELECT note FROM deposit_slips WHERE merchant_id = $1 AND deposit_id = $2",
    [merchantId, depositId],
  );
  return rows[0] ? rows[0].note : undefined;
}
