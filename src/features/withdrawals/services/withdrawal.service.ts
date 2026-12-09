import { MONEY_LOCK_ID } from "@/config/constants";
import { recordAudit, type AuditActor } from "@/features/audit";
import type { MerchantRow } from "@/features/merchants";
import { emitEvent } from "@/features/webhooks";
import { storeWithdrawalSlipSafely } from "@/features/slips/services/slip.service";
import { query, transaction } from "@/shared/db";
import { computeFee } from "@/shared/utils/fee";
import { formatSatang } from "@/shared/utils/money";
import { withdrawalRef } from "../constants/withdrawal-display";
import type { WithdrawalResult, WithdrawalRow, WithdrawalStatus, WithdrawalWithUser } from "../models/withdrawal.model";

const LOCK_SQL = "SELECT pg_advisory_xact_lock($1::int, $2::int)";

function eventData(withdrawal: WithdrawalRow): Record<string, unknown> {
  return {
    withdrawalId: withdrawal.id,
    userId: withdrawal.user_id,
    externalRef: withdrawal.external_ref,
    amount: formatSatang(withdrawal.amount_satang),
    fee: formatSatang(withdrawal.fee_satang),
    netAmount: formatSatang(withdrawal.net_satang),
    status: withdrawal.status,
    destination: { bank: withdrawal.dest_bank, accountNo: withdrawal.dest_account_no },
  };
}

function notify(
  merchantId: number,
  event: "withdrawal.requested" | "withdrawal.paid" | "withdrawal.rejected",
  withdrawal: WithdrawalRow,
  extra: Record<string, unknown> = {},
) {
  void emitEvent(
    merchantId,
    event,
    { ...eventData(withdrawal), ...extra },
    { refType: "withdrawal", refId: withdrawal.id },
  ).catch(() => undefined);
}

function audit(merchantId: number, actor: AuditActor, action: string, withdrawal: WithdrawalRow, text: string) {
  void recordAudit({
    merchantId,
    actor,
    action,
    summary: `${text} ${withdrawalRef(withdrawal.id)} (฿${formatSatang(withdrawal.amount_satang)})`,
    targetType: "withdrawal",
    targetId: withdrawal.id,
  });
}

type Tx = Parameters<Parameters<typeof transaction>[0]>[0];

/** Contributions that are paid, or still waiting inside their time window. */
const ACTIVE_CONTRIBUTION = "(p.status = 'paid' OR (p.status = 'pending' AND p.expires_at >= $2))";

async function pooledActivity(client: Tx, withdrawalId: number): Promise<{ paid: number; waiting: number }> {
  const { rows } = await client.query<{ paid: string; waiting: string }>(
    `SELECT COALESCE(sum(p.amount_satang) FILTER (WHERE p.status = 'paid'), 0) AS paid,
            count(*) FILTER (WHERE p.status = 'pending' AND p.expires_at >= $2) AS waiting
     FROM deposits p WHERE p.payout_id = $1 AND ${ACTIVE_CONTRIBUTION}`,
    [withdrawalId, Date.now()],
  );
  return { paid: Number(rows[0].paid), waiting: Number(rows[0].waiting) };
}

function withdrawalFee(merchant: MerchantRow, amountSatang: number): number {
  return computeFee(amountSatang, merchant.withdraw_fee_bps, merchant.withdraw_fee_fixed_satang);
}

export function requestWithdrawal(
  merchant: MerchantRow,
  userId: number,
  amountSatang: number,
  actor: AuditActor,
  options: { externalRef?: string | null } = {},
): Promise<WithdrawalResult> {
  return transaction(async (client): Promise<WithdrawalResult> => {
    await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchant.id]);

    // Same reference again: hand back the original request (the lock above makes this safe under concurrency).
    if (options.externalRef) {
      const { rows: existing } = await client.query<WithdrawalRow>(
        "SELECT * FROM withdrawals WHERE merchant_id = $1 AND external_ref = $2",
        [merchant.id, options.externalRef],
      );
      if (existing[0]) {
        const same = existing[0].user_id === userId && Number(existing[0].amount_satang) === amountSatang;
        return same
          ? { ok: true, withdrawal: existing[0], replay: true }
          : { ok: false, error: "external_ref_conflict" };
      }
    }

    if (!merchant.withdraw_enabled) return { ok: false, error: "disabled" };
    if (amountSatang < merchant.min_withdraw_satang) return { ok: false, error: "below_min" };
    if (amountSatang > merchant.max_withdraw_satang) return { ok: false, error: "above_max" };

    const { rows: users } = await client.query<{
      id: number;
      first_name: string;
      last_name: string;
      bank: string;
      account_no: string;
      balance_satang: number;
      blocked_at: number | null;
    }>("SELECT * FROM users WHERE id = $1 AND merchant_id = $2 FOR UPDATE", [userId, merchant.id]);
    const user = users[0];
    if (!user) return { ok: false, error: "not_found" };
    if (user.blocked_at) return { ok: false, error: "customer_blocked" };
    if (user.balance_satang < amountSatang) return { ok: false, error: "insufficient_balance" };

    const fee = withdrawalFee(merchant, amountSatang);
    if (fee >= amountSatang) return { ok: false, error: "fee_exceeds_amount" };

    const now = Date.now();
    const created = await client.query<WithdrawalRow>(
      `INSERT INTO withdrawals
         (merchant_id, user_id, amount_satang, fee_satang, net_satang, dest_bank, dest_account_no, dest_account_name,
          external_ref, requested_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        merchant.id,
        userId,
        amountSatang,
        fee,
        amountSatang - fee,
        user.bank,
        user.account_no,
        `${user.first_name} ${user.last_name}`.trim(),
        options.externalRef ?? null,
        now,
      ],
    );
    const withdrawal = created.rows[0];
    await client.query("UPDATE users SET balance_satang = balance_satang - $1 WHERE id = $2", [amountSatang, userId]);
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, withdrawal_id, created_at, actor)
       VALUES ($1, $2, $3, 'withdrawal', $4, $5, $6)`,
      [merchant.id, userId, -amountSatang, withdrawal.id, now, actor.name],
    );
    notify(merchant.id, "withdrawal.requested", withdrawal);
    audit(merchant.id, actor, "withdrawal.requested", withdrawal, "คำขอถอน");
    return { ok: true, withdrawal };
  });
}

async function lockWithdrawal(
  client: Parameters<Parameters<typeof transaction>[0]>[0],
  merchantId: number,
  id: number,
): Promise<WithdrawalRow | undefined> {
  await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchantId]);
  const { rows } = await client.query<WithdrawalRow>(
    "SELECT * FROM withdrawals WHERE merchant_id = $1 AND id = $2 FOR UPDATE",
    [merchantId, id],
  );
  return rows[0];
}

async function refund(
  client: Parameters<Parameters<typeof transaction>[0]>[0],
  merchantId: number,
  withdrawal: WithdrawalRow,
  actor: AuditActor,
  now: number,
) {
  await client.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
    withdrawal.amount_satang,
    withdrawal.user_id,
  ]);
  await client.query(
    `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, withdrawal_id, created_at, actor)
     VALUES ($1, $2, $3, 'withdrawal_refund', $4, $5, $6)`,
    [merchantId, withdrawal.user_id, withdrawal.amount_satang, withdrawal.id, now, actor.name],
  );
}

export function approveWithdrawal(merchantId: number, id: number, actor: AuditActor): Promise<WithdrawalResult> {
  return transaction(async (client): Promise<WithdrawalResult> => {
    const current = await lockWithdrawal(client, merchantId, id);
    if (!current) return { ok: false, error: "not_found" };
    if (current.status !== "pending") return { ok: false, error: "invalid_state" };
    const { rows } = await client.query<WithdrawalRow>(
      "UPDATE withdrawals SET status = 'approved', decided_at = $2, decided_by = $3 WHERE id = $1 RETURNING *",
      [id, Date.now(), actor.name],
    );
    audit(merchantId, actor, "withdrawal.approved", rows[0], "อนุมัติคำขอถอน");
    return { ok: true, withdrawal: rows[0] };
  });
}

export function rejectWithdrawal(
  merchantId: number,
  id: number,
  reason: string,
  actor: AuditActor,
): Promise<WithdrawalResult> {
  return transaction(async (client): Promise<WithdrawalResult> => {
    const current = await lockWithdrawal(client, merchantId, id);
    if (!current) return { ok: false, error: "not_found" };
    if (current.status !== "pending" && current.status !== "approved") return { ok: false, error: "invalid_state" };
    const pooled = await pooledActivity(client, id);
    if (pooled.paid > 0 || pooled.waiting > 0) return { ok: false, error: "pooled_active" };
    const now = Date.now();
    const { rows } = await client.query<WithdrawalRow>(
      `UPDATE withdrawals SET status = 'rejected', reject_reason = $2, decided_at = $3, decided_by = $4
       WHERE id = $1 RETURNING *`,
      [id, reason, now, actor.name],
    );
    await refund(client, merchantId, rows[0], actor, now);
    notify(merchantId, "withdrawal.rejected", rows[0], { reason });
    audit(merchantId, actor, "withdrawal.rejected", rows[0], `ปฏิเสธคำขอถอน (${reason})`);
    return { ok: true, withdrawal: rows[0] };
  });
}

export function markWithdrawalPaid(
  merchantId: number,
  id: number,
  actor: AuditActor,
  note: string | null = null,
): Promise<WithdrawalResult> {
  return transaction(async (client): Promise<WithdrawalResult> => {
    const current = await lockWithdrawal(client, merchantId, id);
    if (!current) return { ok: false, error: "not_found" };
    if (current.status !== "approved" && current.status !== "pending") return { ok: false, error: "invalid_state" };
    // Part of it may already have been paid by depositors; staff then settles only the rest. Money still on its way
    // must land (or time out) first, otherwise it could be counted twice.
    const pooled = await pooledActivity(client, id);
    if (pooled.waiting > 0) return { ok: false, error: "pooled_pending" };
    const pooledNote = pooled.paid > 0 ? `ผู้ฝากโอนให้แล้ว ฿${formatSatang(pooled.paid)}` : null;
    const fullNote = [note, pooledNote].filter(Boolean).join(" · ") || null;
    const now = Date.now();
    const { rows } = await client.query<WithdrawalRow>(
      `UPDATE withdrawals SET status = 'paid', paid_via = 'manual', paid_at = $2,
         decided_at = COALESCE(decided_at, $2), decided_by = COALESCE(decided_by, $3), note = COALESCE($4, note)
       WHERE id = $1 RETURNING *`,
      [id, now, actor.name, fullNote],
    );
    notify(merchantId, "withdrawal.paid", rows[0], { via: "manual" });
    audit(merchantId, actor, "withdrawal.paid", rows[0], "ยืนยันการโอนถอนเอง");
    return { ok: true, withdrawal: rows[0] };
  }).then(async (result) => {
    // Once the payout is committed, keep its slip.
    if (result.ok) await storeWithdrawalSlipSafely(merchantId, id);
    return result;
  });
}

export function cancelWithdrawal(
  merchantId: number,
  id: number,
  actor: AuditActor,
  userId?: number,
): Promise<WithdrawalResult> {
  return transaction(async (client): Promise<WithdrawalResult> => {
    const current = await lockWithdrawal(client, merchantId, id);
    if (!current || (userId !== undefined && current.user_id !== userId)) return { ok: false, error: "not_found" };
    if (current.status !== "pending") return { ok: false, error: "invalid_state" };
    const now = Date.now();
    const { rows } = await client.query<WithdrawalRow>(
      "UPDATE withdrawals SET status = 'cancelled', decided_at = $2, decided_by = $3 WHERE id = $1 RETURNING *",
      [id, now, actor.name],
    );
    await refund(client, merchantId, rows[0], actor, now);
    notify(merchantId, "withdrawal.rejected", rows[0], { reason: "cancelled" });
    audit(merchantId, actor, "withdrawal.cancelled", rows[0], "ยกเลิกคำขอถอน");
    return { ok: true, withdrawal: rows[0] };
  });
}

export async function getWithdrawal(merchantId: number, id: number): Promise<WithdrawalWithUser | undefined> {
  const { rows } = await query<WithdrawalWithUser>(
    `SELECT w.*, u.first_name, u.last_name, u.username FROM withdrawals w JOIN users u ON u.id = w.user_id
     WHERE w.merchant_id = $1 AND w.id = $2`,
    [merchantId, id],
  );
  return rows[0];
}

export async function listWithdrawals(
  merchantId: number,
  options: { status?: WithdrawalStatus | "all"; q?: string; limit?: number } = {},
): Promise<WithdrawalWithUser[]> {
  const clauses = ["w.merchant_id = $1"];
  const params: unknown[] = [merchantId];
  if (options.status && options.status !== "all") {
    params.push(options.status);
    clauses.push(`w.status = $${params.length}`);
  }
  if (options.q) {
    params.push(`%${options.q.replace(/[%_\\]/g, "\\$&")}%`);
    clauses.push(
      `((u.first_name || ' ' || u.last_name) ILIKE $${params.length} OR COALESCE(w.external_ref, '') ILIKE $${params.length} OR ('WD-' || lpad(w.id::text, 6, '0')) ILIKE $${params.length})`,
    );
  }
  const { rows } = await query<WithdrawalWithUser>(
    `SELECT w.*, u.first_name, u.last_name, u.username FROM withdrawals w JOIN users u ON u.id = w.user_id
     WHERE ${clauses.join(" AND ")} ORDER BY w.id DESC LIMIT ${options.limit ?? 100}`,
    params,
  );
  return rows;
}

export async function listUserWithdrawals(merchantId: number, userId: number, limit = 5): Promise<WithdrawalRow[]> {
  const { rows } = await query<WithdrawalRow>(
    "SELECT * FROM withdrawals WHERE merchant_id = $1 AND user_id = $2 ORDER BY id DESC LIMIT $3",
    [merchantId, userId, limit],
  );
  return rows;
}

export async function countPendingWithdrawals(merchantId: number): Promise<{ pending: number; approved: number }> {
  const { rows } = await query<{ pending: number; approved: number }>(
    `SELECT count(*) FILTER (WHERE status = 'pending')::int AS pending,
            count(*) FILTER (WHERE status = 'approved')::int AS approved
     FROM withdrawals WHERE merchant_id = $1`,
    [merchantId],
  );
  return rows[0];
}

export { audit as auditWithdrawal, notify as notifyWithdrawal };
