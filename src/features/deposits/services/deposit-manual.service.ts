import { MONEY_LOCK_ID } from "@/config/constants";
import { recordAudit, type AuditActor } from "@/features/audit";
import { emitDepositPaid } from "@/features/webhooks";
import { transaction } from "@/shared/db";
import { computeFee } from "@/shared/utils/fee";
import { formatSatang } from "@/shared/utils/money";
import { MANUAL_MATCH_KEY, referenceOf } from "../constants/deposit-display";
import type { DepositRow } from "../models/deposit.model";

export type ManualConfirmResult =
  { ok: true; deposit: DepositRow } | { ok: false; error: "not_found" | "invalid_state" | "customer_blocked" };

export function confirmDepositManually(
  merchantId: number,
  depositId: number,
  actor: AuditActor,
): Promise<ManualConfirmResult> {
  return transaction(async (client): Promise<ManualConfirmResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, merchantId]);
    const { rows } = await client.query<
      DepositRow & { blocked_at: number | null; fee_bps: number; fee_fixed_satang: number }
    >(
      `SELECT d.*, u.blocked_at, m.fee_bps, m.fee_fixed_satang
       FROM deposits d JOIN users u ON u.id = d.user_id JOIN merchants m ON m.id = d.merchant_id
       WHERE d.merchant_id = $1 AND d.id = $2 FOR UPDATE OF d`,
      [merchantId, depositId],
    );
    const deposit = rows[0];
    if (!deposit) return { ok: false, error: "not_found" };
    if (deposit.status === "paid" || deposit.status === "cancelled") return { ok: false, error: "invalid_state" };
    if (deposit.blocked_at) return { ok: false, error: "customer_blocked" };

    const now = Date.now();
    const fee = computeFee(deposit.amount_satang, deposit.fee_bps, deposit.fee_fixed_satang);
    const updated = await client.query<DepositRow>(
      `UPDATE deposits SET status = 'paid', paid_at = $2, platform_fee_satang = $3,
         match_key = COALESCE(match_key, $4)
       WHERE id = $1 RETURNING *`,
      [depositId, now, fee, MANUAL_MATCH_KEY],
    );
    await client.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
      deposit.amount_satang,
      deposit.user_id,
    ]);
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, deposit_id, note, actor, created_at)
       VALUES ($1, $2, $3, 'deposit', $4, 'ยืนยันโดยทีมงาน', $5, $6)`,
      [merchantId, deposit.user_id, deposit.amount_satang, depositId, actor.name, now],
    );
    void recordAudit({
      merchantId,
      actor,
      action: "deposit.confirmed_manually",
      summary: `ยืนยันรับเงิน ${referenceOf(depositId)} (฿${formatSatang(deposit.amount_satang)}) ด้วยตัวเอง`,
      targetType: "deposit",
      targetId: depositId,
    });
    void emitDepositPaid(merchantId, depositId).catch(() => undefined);
    return { ok: true, deposit: updated.rows[0] };
  });
}
