import { referenceOf } from "@/features/deposits/constants/deposit-display";
import type { SlipMode } from "@/features/merchants/models/merchant.model";
import { query } from "@/shared/db";
import { randomToken } from "@/shared/security/crypto";
import { signSession } from "@/shared/security/signature";
import type { SlipData } from "../models/slip.model";

/** Short code derived from the money facts, so a slip cannot be edited without the code ceasing to fit. */
export function verifyCodeFor(parts: {
  merchantId: number;
  depositId: number;
  amountSatang: number;
  paidAt: number;
}): string {
  const digest = signSession(`slip:${parts.merchantId}:${parts.depositId}:${parts.amountSatang}:${parts.paidAt}`);
  const code = digest.slice(0, 12).toUpperCase();
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

/** Whether a customer may see the slip of a paid deposit under the shop's slip mode. */
export function slipVisible(mode: SlipMode, issuedAt: number | null): boolean {
  if (mode === "auto") return true;
  if (mode === "manual") return issuedAt !== null;
  return false;
}

interface SlipRow {
  id: number;
  user_id: number;
  merchant_id: number;
  amount_satang: number;
  paid_at: number;
  external_ref: string | null;
  memo: string | null;
  slip_issued_at: number | null;
  checkout_token: string | null;
  slip_mode: SlipMode;
  shop_name: string;
  first_name: string;
  last_name: string;
  bank: string;
  account_no: string;
  receiver_bank: string | null;
  receiver_account_no: string | null;
  receiver_account_name: string | null;
}

const SLIP_SELECT = `
  SELECT d.id, d.user_id, d.merchant_id, d.amount_satang, d.paid_at, d.external_ref, d.memo, d.slip_issued_at,
         d.checkout_token, m.slip_mode, m.name AS shop_name, u.first_name, u.last_name, u.bank, u.account_no,
         r.bank AS receiver_bank, r.account_no AS receiver_account_no, r.account_name AS receiver_account_name
  FROM deposits d
  JOIN merchants m ON m.id = d.merchant_id
  JOIN users u ON u.id = d.user_id
  LEFT JOIN receiver_accounts r ON r.id = d.receiver_id
  WHERE d.status = 'paid' AND d.paid_at IS NOT NULL`;

/** Every paid deposit can have a public slip link; create its token the first time it is needed. */
async function tokenFor(row: SlipRow): Promise<string> {
  if (row.checkout_token) return row.checkout_token;
  const { rows } = await query<{ checkout_token: string }>(
    "UPDATE deposits SET checkout_token = COALESCE(checkout_token, $2) WHERE id = $1 RETURNING checkout_token",
    [row.id, randomToken(18)],
  );
  return rows[0].checkout_token;
}

async function toSlip(row: SlipRow): Promise<SlipData> {
  const paidAt = Number(row.paid_at);
  const amountSatang = Number(row.amount_satang);
  return {
    shopName: row.shop_name,
    amountSatang,
    // The platform fee is billed to the shop, so it is not printed on the customer's slip.
    feeSatang: 0,
    paidAt,
    reference: referenceOf(row.id),
    memo: row.memo ?? (row.external_ref ? `อ้างอิง ${row.external_ref}` : ""),
    from: { name: `${row.first_name} ${row.last_name}`.trim(), bank: row.bank, accountNo: row.account_no },
    to: {
      name: row.receiver_account_name ?? row.shop_name,
      bank: row.receiver_bank ?? "OTHER",
      accountNo: row.receiver_account_no ?? "",
    },
    verifyCode: verifyCodeFor({ merchantId: row.merchant_id, depositId: row.id, amountSatang, paidAt }),
    token: await tokenFor(row),
  };
}

export interface StaffSlip {
  mode: SlipMode;
  /** Whether the customer can currently see this slip. */
  visibleToCustomer: boolean;
  issuedAt: number | null;
  slip: SlipData;
}

/** A paid deposit's slip for staff, together with how the shop's slip mode treats it. Null when there is no paid deposit. */
export async function getStaffSlip(merchantId: number, depositId: number): Promise<StaffSlip | null> {
  const { rows } = await query<SlipRow>(`${SLIP_SELECT} AND d.merchant_id = $1 AND d.id = $2`, [merchantId, depositId]);
  const row = rows[0];
  if (!row) return null;
  return {
    mode: row.slip_mode,
    visibleToCustomer: slipVisible(row.slip_mode, row.slip_issued_at),
    issuedAt: row.slip_issued_at === null ? null : Number(row.slip_issued_at),
    slip: await toSlip(row),
  };
}

/** Slip for a paid deposit, for staff of that shop (ignores the mode, which only governs customers). */
export async function getSlipForDeposit(merchantId: number, depositId: number): Promise<SlipData | null> {
  return (await getStaffSlip(merchantId, depositId))?.slip ?? null;
}

/** The customer's own slip for one of their deposits, if the shop's slip mode shows it. */
export async function getSlipForCustomer(
  merchantId: number,
  userId: number,
  depositId: number,
): Promise<SlipData | null> {
  const { rows } = await query<SlipRow>(`${SLIP_SELECT} AND d.merchant_id = $1 AND d.user_id = $2 AND d.id = $3`, [
    merchantId,
    userId,
    depositId,
  ]);
  const row = rows[0];
  return row && slipVisible(row.slip_mode, row.slip_issued_at) ? toSlip(row) : null;
}

/** Slip by its public link token, only while the shop's slip mode shows it. */
export async function getSlipByToken(token: string): Promise<SlipData | null> {
  if (!/^[\w-]{10,64}$/.test(token)) return null;
  const { rows } = await query<SlipRow>(`${SLIP_SELECT} AND d.checkout_token = $1`, [token]);
  const row = rows[0];
  return row && slipVisible(row.slip_mode, row.slip_issued_at) ? toSlip(row) : null;
}

/** Staff issue a slip in "manual" mode. Optionally sets the note printed on it. */
export async function issueSlip(
  merchantId: number,
  depositId: number,
  memo: string | null,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "wrong_mode" }> {
  const { rows } = await query<{ slip_mode: SlipMode }>(
    `SELECT m.slip_mode FROM deposits d JOIN merchants m ON m.id = d.merchant_id
     WHERE d.merchant_id = $1 AND d.id = $2 AND d.status = 'paid'`,
    [merchantId, depositId],
  );
  if (!rows[0]) return { ok: false, error: "not_found" };
  if (rows[0].slip_mode !== "manual") return { ok: false, error: "wrong_mode" };
  await query(
    "UPDATE deposits SET slip_issued_at = COALESCE(slip_issued_at, $3), memo = COALESCE($4, memo) WHERE merchant_id = $1 AND id = $2",
    [merchantId, depositId, Date.now(), memo],
  );
  return { ok: true };
}

/** Withdraws a manually issued slip from customers. */
export async function revokeSlip(merchantId: number, depositId: number): Promise<void> {
  await query("UPDATE deposits SET slip_issued_at = NULL WHERE merchant_id = $1 AND id = $2", [merchantId, depositId]);
}

/** Latest paid deposits, used to pre-fill the manual slip studio. */
export async function listRecentSlips(merchantId: number, limit = 12): Promise<{ id: number; slip: SlipData }[]> {
  const { rows } = await query<SlipRow>(
    `${SLIP_SELECT} AND d.merchant_id = $1 ORDER BY d.paid_at DESC LIMIT ${limit}`,
    [merchantId],
  );
  return Promise.all(rows.map(async (row) => ({ id: row.id, slip: await toSlip(row) })));
}
