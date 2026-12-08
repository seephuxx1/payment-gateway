import { BANGKOK_OFFSET_MS, DAY_MS, OVERVIEW_ROW_LIMIT } from "@/config/constants";
import type { BankEventRow } from "@/features/bank-events/models/bank-event.model";
import type { DepositWithUser } from "@/features/deposits/models/deposit.model";
import { query } from "@/shared/db";
import type { Overview } from "../models/overview.model";

interface OverviewStatsRow {
  users: number;
  total_balance: number;
  paid_today_count: number;
  paid_today_sum: number;
  pending: number;
  unmatched: number;
}

function startOfTodayBangkok(now: number): number {
  return Math.floor((now + BANGKOK_OFFSET_MS) / DAY_MS) * DAY_MS - BANGKOK_OFFSET_MS;
}

export async function getOverview(merchantId: number): Promise<Overview> {
  const now = Date.now();
  const startOfToday = startOfTodayBangkok(now);

  const [stats, deposits, events] = await Promise.all([
    query<OverviewStatsRow>(
      `SELECT
         (SELECT count(*) FROM users WHERE merchant_id = $3)                       AS users,
         (SELECT COALESCE(sum(balance_satang), 0)::bigint FROM users
            WHERE merchant_id = $3)                                                AS total_balance,
         (SELECT count(*) FROM deposits
            WHERE merchant_id = $3 AND status = 'paid' AND paid_at >= $1)          AS paid_today_count,
         (SELECT COALESCE(sum(amount_satang), 0)::bigint FROM deposits
            WHERE merchant_id = $3 AND status = 'paid' AND paid_at >= $1)          AS paid_today_sum,
         (SELECT count(*) FROM deposits
            WHERE merchant_id = $3 AND status = 'pending' AND expires_at >= $2)    AS pending,
         (SELECT count(*) FROM bank_events
            WHERE merchant_id = $3 AND status = 'unmatched')                       AS unmatched`,
      [startOfToday, now, merchantId],
    ),
    query<DepositWithUser>(
      `SELECT d.*, u.first_name, u.last_name
       FROM deposits d JOIN users u ON u.id = d.user_id
       WHERE d.merchant_id = $2
       ORDER BY d.id DESC LIMIT $1`,
      [OVERVIEW_ROW_LIMIT, merchantId],
    ),
    query<BankEventRow>(
      `SELECT id, kind, amount_satang, raw_text, received_at, status, note, deposit_id
       FROM bank_events WHERE merchant_id = $2 ORDER BY id DESC LIMIT $1`,
      [OVERVIEW_ROW_LIMIT, merchantId],
    ),
  ]);

  const row = stats.rows[0];
  return {
    now,
    users: row.users,
    totalBalanceSatang: row.total_balance,
    paidTodayCount: row.paid_today_count,
    paidTodaySatang: row.paid_today_sum,
    pending: row.pending,
    unmatched: row.unmatched,
    recentDeposits: deposits.rows,
    recentEvents: events.rows,
  };
}
