import { DEPOSIT_TTL_MS, MONEY_LOCK_ID } from "@/config/constants";
import { recordAudit, type AuditActor } from "@/features/audit";
import { referenceOf } from "@/features/deposits/constants/deposit-display";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import type { MerchantRow } from "@/features/merchants";
import { storeWithdrawalSlipSafely } from "@/features/slips/services/slip.service";
import { emitDepositPaid } from "@/features/webhooks";
import { query, transaction } from "@/shared/db";
import { randomToken } from "@/shared/security/crypto";
import { computeFee } from "@/shared/utils/fee";
import { formatSatang } from "@/shared/utils/money";
import { withdrawalRef } from "../constants/withdrawal-display";
import type { WithdrawalError, WithdrawalRow } from "../models/withdrawal.model";
import { auditWithdrawal, notifyWithdrawal } from "./withdrawal.service";

/**
 * Pooled payouts: instead of the shop paying an approved withdrawal, other customers' deposits are paid straight to
 * the withdrawer's account. Each such deposit (deposits.payout_id) is a contribution; the withdrawal is done once the
 * confirmed contributions reach net_satang. The shop's bank messages never show these transfers, so the receiver (or
 * staff) confirms each one, and only then is the depositor credited.
 */

const LOCK_SQL = "SELECT pg_advisory_xact_lock($1::int, $2::int)";

type Tx = Parameters<Parameters<typeof transaction>[0]>[0];

export interface PooledTarget {
  depositId: number;
  amountSatang: number;
  expiresAt: number;
  bank: string;
  accountNo: string;
  accountName: string;
}

export interface Contribution {
  id: number;
  user_id: number;
  first_name: string;
  last_name: string;
  amount_satang: number;
  status: DepositRow["status"];
  created_at: number;
  expires_at: number;
  paid_at: number | null;
}

/** Money received plus money still on its way (inside its time window) for one withdrawal. */
async function totals(client: Tx, withdrawalId: number, now: number, excludeDepositId = 0) {
  const { rows } = await client.query<{ paid: string; waiting: string }>(
    `SELECT COALESCE(sum(amount_satang) FILTER (WHERE status = 'paid'), 0) AS paid,
            COALESCE(sum(amount_satang) FILTER (WHERE status = 'pending' AND expires_at >= $2), 0) AS waiting
     FROM deposits WHERE payout_id = $1 AND id <> $3`,
    [withdrawalId, now, excludeDepositId],
  );
  return { paid: Number(rows[0].paid), waiting: Number(rows[0].waiting) };
}

/**
 * Picks the approved, opened withdrawal this deposit should be paid to and reserves the amount on it.
 * Prefers one the amount completes exactly, then the oldest; never leaves a remainder smaller than the shop's minimum
 * deposit. Returns null when nothing fits, so the caller falls back to the shop's own account.
 */
export function allocatePooledDeposit(
  merchant: MerchantRow,
  userId: number,
  amountSatang: number,
): Promise<PooledTarget | null> {
  if (!merchant.pooled_payout_enabled) return Promise.resolve(null);
  return transaction(async (client): Promise<PooledTarget | null> => {
    await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchant.id]);
    const now = Date.now();

    const blocked = await client.query("SELECT 1 FROM users WHERE id = $1 AND blocked_at IS NOT NULL", [userId]);
    if ((blocked.rowCount ?? 0) > 0) return null;

    const existing = await client.query<DepositRow & { dest_bank: string; dest_account_no: string; dest_name: string }>(
      `SELECT d.*, w.dest_bank, w.dest_account_no, w.dest_account_name AS dest_name
       FROM deposits d JOIN withdrawals w ON w.id = d.payout_id
       WHERE d.merchant_id = $1 AND d.user_id = $2 AND d.status = 'pending' AND d.expires_at >= $3
         AND d.payout_id IS NOT NULL AND d.amount_satang = $4 AND w.status = 'approved'`,
      [merchant.id, userId, now, amountSatang],
    );
    const again = existing.rows[0];
    if (again) {
      return {
        depositId: again.id,
        amountSatang: again.amount_satang,
        expiresAt: again.expires_at,
        bank: again.dest_bank,
        accountNo: again.dest_account_no,
        accountName: again.dest_name,
      };
    }

    const { rows } = await client.query<WithdrawalRow & { remaining: string }>(
      `SELECT w.*, w.net_satang - COALESCE((
                SELECT sum(p.amount_satang) FROM deposits p
                WHERE p.payout_id = w.id AND (p.status = 'paid' OR (p.status = 'pending' AND p.expires_at >= $3))
              ), 0) AS remaining
       FROM withdrawals w
       WHERE w.merchant_id = $1 AND w.status = 'approved' AND w.pooled_at IS NOT NULL AND w.user_id <> $2
       ORDER BY w.pooled_at, w.id
       FOR UPDATE OF w`,
      [merchant.id, userId, now],
    );
    const fits = rows
      .map((row) => ({ row, remaining: Number(row.remaining) }))
      .filter(
        ({ remaining }) =>
          remaining >= amountSatang &&
          (remaining === amountSatang || remaining - amountSatang >= merchant.min_deposit_satang),
      );
    const pick = fits.find(({ remaining }) => remaining === amountSatang) ?? fits[0];
    if (!pick) return null;

    const expiresAt = now + DEPOSIT_TTL_MS;
    const created = await client.query<{ id: number }>(
      `INSERT INTO deposits
         (merchant_id, user_id, base_satang, amount_satang, created_at, expires_at, checkout_token, payout_id)
       VALUES ($1, $2, $3, $3, $4, $5, $6, $7) RETURNING id`,
      [merchant.id, userId, amountSatang, now, expiresAt, randomToken(18), pick.row.id],
    );
    return {
      depositId: created.rows[0].id,
      amountSatang,
      expiresAt,
      bank: pick.row.dest_bank,
      accountNo: pick.row.dest_account_no,
      accountName: pick.row.dest_account_name,
    };
  });
}

export type PoolingResult = { ok: true; withdrawal: WithdrawalRow } | { ok: false; error: WithdrawalError };

/** Opens or closes an approved withdrawal for contributions. Closing waits until nothing is on its way. */
export function setPooling(merchantId: number, id: number, open: boolean, actor: AuditActor): Promise<PoolingResult> {
  return transaction(async (client): Promise<PoolingResult> => {
    await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchantId]);
    const { rows } = await client.query<WithdrawalRow & { pooled_payout_enabled: boolean }>(
      `SELECT w.*, m.pooled_payout_enabled FROM withdrawals w JOIN merchants m ON m.id = w.merchant_id
       WHERE w.merchant_id = $1 AND w.id = $2 FOR UPDATE OF w`,
      [merchantId, id],
    );
    const current = rows[0];
    if (!current) return { ok: false, error: "not_found" };
    if (current.status !== "approved") return { ok: false, error: "invalid_state" };
    if (open && !current.pooled_payout_enabled) return { ok: false, error: "pooled_disabled" };
    if (!open) {
      const { waiting } = await totals(client, id, Date.now());
      if (waiting > 0) return { ok: false, error: "pooled_pending" };
    }
    const updated = await client.query<WithdrawalRow>(
      "UPDATE withdrawals SET pooled_at = $2 WHERE id = $1 RETURNING *",
      [id, open ? Date.now() : null],
    );
    auditWithdrawal(
      merchantId,
      actor,
      open ? "withdrawal.pool_opened" : "withdrawal.pool_closed",
      updated.rows[0],
      open ? "เปิดรับยอดจากผู้ฝากให้" : "ปิดรับยอดจากผู้ฝากของ",
    );
    return { ok: true, withdrawal: updated.rows[0] };
  });
}

export type ConfirmContributionResult =
  | { ok: true; completed: boolean }
  | { ok: false; error: "not_found" | "invalid_state" | "customer_blocked" | "over_filled" };

/**
 * The receiver (`receiverUserId`) or staff confirms that a contribution landed. Credits the depositor and, once the
 * confirmed amounts reach the net amount, marks the withdrawal paid and stores its slip.
 */
export function confirmContribution(
  merchantId: number,
  depositId: number,
  actor: AuditActor,
  receiverUserId?: number,
): Promise<ConfirmContributionResult> {
  return transaction(async (client): Promise<ConfirmContributionResult> => {
    await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchantId]);
    const found = await client.query<
      DepositRow & { blocked_at: number | null; fee_bps: number; fee_fixed_satang: number }
    >(
      `SELECT d.*, u.blocked_at, m.fee_bps, m.fee_fixed_satang
       FROM deposits d JOIN users u ON u.id = d.user_id JOIN merchants m ON m.id = d.merchant_id
       WHERE d.merchant_id = $1 AND d.id = $2 AND d.payout_id IS NOT NULL FOR UPDATE OF d`,
      [merchantId, depositId],
    );
    const deposit = found.rows[0];
    if (!deposit) return { ok: false, error: "not_found" };
    const locked = await client.query<WithdrawalRow>("SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE", [
      deposit.payout_id,
    ]);
    const withdrawal = locked.rows[0];
    if (!withdrawal || (receiverUserId !== undefined && withdrawal.user_id !== receiverUserId)) {
      return { ok: false, error: "not_found" };
    }
    if (deposit.status === "paid" || deposit.status === "cancelled" || withdrawal.status !== "approved") {
      return { ok: false, error: "invalid_state" };
    }
    if (deposit.blocked_at) return { ok: false, error: "customer_blocked" };

    const now = Date.now();
    // A transfer confirmed after its time window ran out is fine as long as the room it used is still free.
    const others = await totals(client, withdrawal.id, now, deposit.id);
    if (others.paid + others.waiting + deposit.amount_satang > Number(withdrawal.net_satang)) {
      return { ok: false, error: "over_filled" };
    }

    const fee = computeFee(deposit.amount_satang, deposit.fee_bps, deposit.fee_fixed_satang);
    await client.query("UPDATE deposits SET status = 'paid', paid_at = $2, platform_fee_satang = $3 WHERE id = $1", [
      deposit.id,
      now,
      fee,
    ]);
    await client.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
      deposit.amount_satang,
      deposit.user_id,
    ]);
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, deposit_id, note, actor, created_at)
       VALUES ($1, $2, $3, 'deposit', $4, $5, $6, $7)`,
      [
        merchantId,
        deposit.user_id,
        deposit.amount_satang,
        deposit.id,
        `โอนให้ ${withdrawalRef(withdrawal.id)}`,
        actor.name,
        now,
      ],
    );

    const completed = others.paid + deposit.amount_satang >= Number(withdrawal.net_satang);
    let finished: WithdrawalRow | null = null;
    if (completed) {
      const count = await client.query<{ n: string }>(
        "SELECT count(*) AS n FROM deposits WHERE payout_id = $1 AND status = 'paid'",
        [withdrawal.id],
      );
      const done = await client.query<WithdrawalRow>(
        `UPDATE withdrawals SET status = 'paid', paid_via = 'pooled', paid_at = $2,
           decided_at = COALESCE(decided_at, $2), decided_by = COALESCE(decided_by, $3),
           note = COALESCE(note, $4)
         WHERE id = $1 RETURNING *`,
        [withdrawal.id, now, actor.name, `รับจากผู้ฝาก ${count.rows[0].n} รายการ`],
      );
      finished = done.rows[0];
    }

    void recordAudit({
      merchantId,
      actor,
      action: "deposit.pooled_confirmed",
      summary: `ยืนยันว่าผู้รับได้รับเงิน ${referenceOf(deposit.id)} (฿${formatSatang(deposit.amount_satang)}) ของ ${withdrawalRef(withdrawal.id)}`,
      targetType: "deposit",
      targetId: deposit.id,
    });
    void emitDepositPaid(merchantId, deposit.id).catch(() => undefined);
    if (finished) {
      notifyWithdrawal(merchantId, "withdrawal.paid", finished, { via: "pooled" });
      auditWithdrawal(merchantId, actor, "withdrawal.paid", finished, "ปิดคำขอถอน (ผู้ฝากโอนครบยอด)");
    }
    return { ok: true, completed };
  }).then(async (result) => {
    if (result.ok && result.completed) {
      const { rows } = await query<{ payout_id: number }>("SELECT payout_id FROM deposits WHERE id = $1", [depositId]);
      if (rows[0]) await storeWithdrawalSlipSafely(merchantId, Number(rows[0].payout_id));
    }
    return result;
  });
}

export async function listContributions(merchantId: number, withdrawalId: number): Promise<Contribution[]> {
  const { rows } = await query<Contribution>(
    `SELECT d.id, d.user_id, u.first_name, u.last_name, d.amount_satang, d.status, d.created_at, d.expires_at, d.paid_at
     FROM deposits d JOIN users u ON u.id = d.user_id
     WHERE d.merchant_id = $1 AND d.payout_id = $2 AND d.status IN ('pending', 'paid', 'expired')
     ORDER BY d.id`,
    [merchantId, withdrawalId],
  );
  return rows;
}

/** Transfers headed to this customer's own withdrawals that still wait for them to say "received". */
export async function listIncomingForReceiver(
  merchantId: number,
  userId: number,
): Promise<(Contribution & { withdrawal_id: number })[]> {
  const { rows } = await query<Contribution & { withdrawal_id: number }>(
    `SELECT d.id, d.user_id, u.first_name, u.last_name, d.amount_satang, d.status, d.created_at, d.expires_at, d.paid_at,
            w.id AS withdrawal_id
     FROM deposits d JOIN withdrawals w ON w.id = d.payout_id JOIN users u ON u.id = d.user_id
     WHERE d.merchant_id = $1 AND w.user_id = $2 AND w.status = 'approved' AND d.status IN ('pending', 'expired')
       AND d.expires_at > $3
     ORDER BY d.id DESC LIMIT 20`,
    [merchantId, userId, Date.now() - 24 * 60 * 60_000],
  );
  return rows;
}

export async function pooledProgress(withdrawalId: number): Promise<{ receivedSatang: number; waitingSatang: number }> {
  const { rows } = await query<{ paid: string; waiting: string }>(
    `SELECT COALESCE(sum(amount_satang) FILTER (WHERE status = 'paid'), 0) AS paid,
            COALESCE(sum(amount_satang) FILTER (WHERE status = 'pending' AND expires_at >= $2), 0) AS waiting
     FROM deposits WHERE payout_id = $1`,
    [withdrawalId, Date.now()],
  );
  return { receivedSatang: Number(rows[0].paid), waitingSatang: Number(rows[0].waiting) };
}
