import { withdrawalRef } from "@/features/withdrawals/constants/withdrawal-display";
import { query } from "@/shared/db";
import { logger } from "@/shared/logging/logger";
import { signSession } from "@/shared/security/signature";
import type { SlipData } from "../models/slip.model";

/**
 * The transfer slip of a withdrawal. It is made the moment a withdrawal is marked paid (by staff, or confirmed from the
 * bank's outgoing message), stored as a snapshot, and shown in the back office only. Customers never get a slip.
 */

export function verifyCodeFor(parts: {
  merchantId: number;
  withdrawalId: number;
  netSatang: number;
  paidAt: number;
}): string {
  const digest = signSession(`slip-wd:${parts.merchantId}:${parts.withdrawalId}:${parts.netSatang}:${parts.paidAt}`);
  const code = digest.slice(0, 12).toUpperCase();
  return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

interface WithdrawalSlipRow {
  id: number;
  merchant_id: number;
  status: string;
  net_satang: number;
  fee_satang: number;
  amount_satang: number;
  paid_at: number | null;
  note: string | null;
  dest_bank: string;
  dest_account_no: string;
  dest_account_name: string;
  slip: SlipData | null;
  shop_name: string;
  from_bank: string | null;
  from_account_no: string | null;
  paid_via: string | null;
}

const SELECT = `
  SELECT w.id, w.merchant_id, w.status, w.net_satang, w.fee_satang, w.amount_satang, w.paid_at, w.note,
         w.dest_bank, w.dest_account_no, w.dest_account_name, w.slip, m.name AS shop_name,
         r.bank AS from_bank, r.account_no AS from_account_no, w.paid_via
  FROM withdrawals w
  JOIN merchants m ON m.id = w.merchant_id
  LEFT JOIN bank_events e ON e.id = w.bank_event_id
  LEFT JOIN receiver_accounts r ON r.id = e.receiver_id
  WHERE w.merchant_id = $1 AND w.id = $2`;

function buildSlip(row: WithdrawalSlipRow): SlipData {
  const paidAt = Number(row.paid_at);
  const netSatang = Number(row.net_satang);
  return {
    title: "ใบสลิปการโอนเงิน",
    statusLabel: "โอนสำเร็จ",
    shopName: row.shop_name,
    amountSatang: netSatang,
    feeSatang: Number(row.fee_satang),
    paidAt,
    reference: withdrawalRef(row.id),
    memo: row.note ?? "",
    // When the payout was confirmed from a bank message we know which account it left from; otherwise only the shop.
    from:
      row.paid_via === "pooled"
        ? { name: "ผู้ฝากเงินในระบบ", bank: "OTHER", accountNo: "", detail: row.shop_name }
        : { name: row.shop_name, bank: row.from_bank ?? "OTHER", accountNo: row.from_account_no ?? "" },
    to: { name: row.dest_account_name, bank: row.dest_bank, accountNo: row.dest_account_no },
    verifyCode: verifyCodeFor({ merchantId: row.merchant_id, withdrawalId: row.id, netSatang, paidAt }),
  };
}

async function load(merchantId: number, withdrawalId: number): Promise<WithdrawalSlipRow | null> {
  const { rows } = await query<WithdrawalSlipRow>(SELECT, [merchantId, withdrawalId]);
  return rows[0] ?? null;
}

/** Saves the slip of a paid withdrawal once. Safe to call again; an existing slip is never overwritten. */
export async function storeWithdrawalSlip(merchantId: number, withdrawalId: number): Promise<SlipData | null> {
  const row = await load(merchantId, withdrawalId);
  if (!row || row.status !== "paid" || row.paid_at === null) return null;
  if (row.slip) return row.slip;
  const slip = buildSlip(row);
  await query("UPDATE withdrawals SET slip = $3 WHERE merchant_id = $1 AND id = $2 AND slip IS NULL", [
    merchantId,
    withdrawalId,
    JSON.stringify(slip),
  ]);
  return (await load(merchantId, withdrawalId))?.slip ?? slip;
}

/** Same as {@link storeWithdrawalSlip} but never throws: a slip problem must not undo a payout that already happened. */
export async function storeWithdrawalSlipSafely(merchantId: number, withdrawalId: number): Promise<void> {
  try {
    await storeWithdrawalSlip(merchantId, withdrawalId);
  } catch (error) {
    logger.error("slips", "could not store withdrawal slip", error, { merchantId, withdrawalId });
  }
}

/** The stored slip of a paid withdrawal (created now for payouts that were marked paid before slips existed). */
export async function getWithdrawalSlip(merchantId: number, withdrawalId: number): Promise<SlipData | null> {
  return storeWithdrawalSlip(merchantId, withdrawalId);
}
