import { MONEY_LOCK_ID } from "@/config/constants";
import { recordAudit, type AuditActor } from "@/features/audit";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import type { UserRow } from "@/features/users";
import type { WithdrawalRow } from "@/features/withdrawals";
import { emitEvent } from "@/features/webhooks";
import { query, transaction } from "@/shared/db";
import { formatSatang } from "@/shared/utils/money";
import type { CustomerDetail, CustomerFilters, CustomerListRow, LedgerEntry } from "../models/customer.model";

const CUSTOMER_PAGE_SIZE = 20;

export async function listCustomers(
  merchantId: number,
  filters: CustomerFilters,
): Promise<{ rows: CustomerListRow[]; total: number; page: number; pageCount: number }> {
  const clauses = ["u.merchant_id = $1"];
  const params: unknown[] = [merchantId];
  if (filters.q) {
    params.push(`%${filters.q.replace(/[%_\\]/g, "\\$&")}%`);
    const like = `$${params.length}`;
    clauses.push(
      `((u.first_name || ' ' || u.last_name) ILIKE ${like} OR COALESCE(u.username, '') ILIKE ${like} OR u.account_no LIKE ${like})`,
    );
  }
  if (filters.status === "blocked") clauses.push("u.blocked_at IS NOT NULL");
  const where = clauses.join(" AND ");

  const count = await query<{ total: number }>(`SELECT count(*)::int AS total FROM users u WHERE ${where}`, params);
  const total = count.rows[0].total;
  const pageCount = Math.max(1, Math.ceil(total / CUSTOMER_PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);

  const { rows } = await query<CustomerListRow>(
    `SELECT u.*,
       (SELECT count(*) FROM deposits d WHERE d.user_id = u.id AND d.status = 'paid')::int AS deposit_count,
       (SELECT COALESCE(sum(d.amount_satang), 0) FROM deposits d WHERE d.user_id = u.id AND d.status = 'paid')::bigint AS deposit_sum,
       (SELECT max(d.paid_at) FROM deposits d WHERE d.user_id = u.id AND d.status = 'paid') AS last_deposit_at
     FROM users u WHERE ${where}
     ORDER BY u.id DESC LIMIT ${CUSTOMER_PAGE_SIZE} OFFSET ${(page - 1) * CUSTOMER_PAGE_SIZE}`,
    params,
  );
  return { rows, total, page, pageCount };
}

export async function searchCustomers(merchantId: number, text: string, limit = 8): Promise<UserRow[]> {
  const like = `%${text.replace(/[%_\\]/g, "\\$&")}%`;
  const { rows } = await query<UserRow>(
    `SELECT * FROM users WHERE merchant_id = $1
       AND ((first_name || ' ' || last_name) ILIKE $2 OR COALESCE(username, '') ILIKE $2 OR account_no LIKE $2)
     ORDER BY id DESC LIMIT ${limit}`,
    [merchantId, like],
  );
  return rows;
}

export async function getCustomerDetail(merchantId: number, id: number): Promise<CustomerDetail | null> {
  const { rows } = await query<UserRow>("SELECT * FROM users WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
  const user = rows[0];
  if (!user) return null;

  const [stats, deposits, withdrawals, ledger] = await Promise.all([
    query<{ deposit_count: number; deposit_sum: number; withdrawn: number; pending: number }>(
      `SELECT
         (SELECT count(*) FROM deposits WHERE user_id = $1 AND status = 'paid')::int AS deposit_count,
         (SELECT COALESCE(sum(amount_satang), 0) FROM deposits WHERE user_id = $1 AND status = 'paid')::bigint AS deposit_sum,
         (SELECT COALESCE(sum(net_satang), 0) FROM withdrawals WHERE user_id = $1 AND status = 'paid')::bigint AS withdrawn,
         (SELECT count(*) FROM withdrawals WHERE user_id = $1 AND status IN ('pending','approved'))::int AS pending`,
      [id],
    ),
    query<DepositRow>("SELECT * FROM deposits WHERE merchant_id = $1 AND user_id = $2 ORDER BY id DESC LIMIT 8", [
      merchantId,
      id,
    ]),
    query<WithdrawalRow>("SELECT * FROM withdrawals WHERE merchant_id = $1 AND user_id = $2 ORDER BY id DESC LIMIT 8", [
      merchantId,
      id,
    ]),
    query<LedgerEntry>(
      `SELECT id, delta_satang, reason, created_at, note, actor, deposit_id, withdrawal_id
       FROM ledger WHERE merchant_id = $1 AND user_id = $2 ORDER BY id DESC LIMIT 20`,
      [merchantId, id],
    ),
  ]);
  const s = stats.rows[0];
  return {
    user,
    stats: {
      depositCount: s.deposit_count,
      depositSatang: s.deposit_sum,
      withdrawnSatang: s.withdrawn,
      pendingWithdrawals: s.pending,
    },
    deposits: deposits.rows,
    withdrawals: withdrawals.rows,
    ledger: ledger.rows,
  };
}

export type AdjustError = "not_found" | "insufficient_balance" | "invalid_amount";

export function adjustBalance(
  merchantId: number,
  userId: number,
  deltaSatang: number,
  reason: string,
  actor: AuditActor,
): Promise<{ ok: true; balanceSatang: number } | { ok: false; error: AdjustError }> {
  if (!Number.isInteger(deltaSatang) || deltaSatang === 0)
    return Promise.resolve({ ok: false, error: "invalid_amount" });

  return transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, merchantId]);
    const { rows } = await client.query<UserRow>("SELECT * FROM users WHERE id = $1 AND merchant_id = $2 FOR UPDATE", [
      userId,
      merchantId,
    ]);
    const user = rows[0];
    if (!user) return { ok: false as const, error: "not_found" as const };
    if (user.balance_satang + deltaSatang < 0) return { ok: false as const, error: "insufficient_balance" as const };

    const updated = await client.query<{ balance_satang: number }>(
      "UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2 RETURNING balance_satang",
      [deltaSatang, userId],
    );
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, note, actor, created_at)
       VALUES ($1, $2, $3, 'adjustment', $4, $5, $6)`,
      [merchantId, userId, deltaSatang, reason, actor.name, Date.now()],
    );
    void recordAudit({
      merchantId,
      actor,
      action: "customer.balance_adjusted",
      summary: `ปรับเครดิต ${user.first_name} ${user.last_name} ${deltaSatang > 0 ? "+" : "-"}฿${formatSatang(Math.abs(deltaSatang))} (${reason})`,
      targetType: "customer",
      targetId: userId,
    });
    void emitEvent(
      merchantId,
      "balance.adjusted",
      { userId, delta: formatSatang(deltaSatang), balance: formatSatang(updated.rows[0].balance_satang), reason },
      { refType: "user", refId: userId },
    ).catch(() => undefined);
    return { ok: true as const, balanceSatang: updated.rows[0].balance_satang };
  });
}

export async function setCustomerBlocked(
  merchantId: number,
  userId: number,
  blocked: boolean,
  actor: AuditActor,
): Promise<boolean> {
  const result = await query("UPDATE users SET blocked_at = $3 WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    userId,
    blocked ? Date.now() : null,
  ]);
  if ((result.rowCount ?? 0) === 0) return false;
  void recordAudit({
    merchantId,
    actor,
    action: blocked ? "customer.blocked" : "customer.unblocked",
    summary: `${blocked ? "ระงับ" : "ปลดระงับ"}ลูกค้า #${userId}`,
    targetType: "customer",
    targetId: userId,
  });
  return true;
}
