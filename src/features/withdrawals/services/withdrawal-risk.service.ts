import { query } from "@/shared/db";
import { formatBaht } from "@/shared/utils/money";
import type { CustomerFootprint, RiskCheck, RiskLevel, WithdrawalRisk } from "../models/withdrawal-risk.model";
import type { WithdrawalRow } from "../models/withdrawal.model";

const HOUR_MS = 3_600_000;
const NEW_ACCOUNT_MS = 24 * HOUR_MS;
const QUICK_WITHDRAW_MS = 10 * 60_000;
const SCORE = { fail: 40, warn: 15, info: 0, pass: 0 } as const;

interface FootprintRow {
  created_at: number;
  blocked_at: number | null;
  balance_satang: number;
  deposit_count: number;
  deposit_sum: number;
  last_deposit_at: number | null;
  adjustment_sum: number;
  withdrawn_sum: number;
  paid_count: number;
  avg_paid: number | null;
  last24h: number;
  max_withdraw: number;
}

async function loadFootprint(merchantId: number, withdrawal: WithdrawalRow, now: number) {
  const { rows } = await query<FootprintRow>(
    `SELECT u.created_at, u.blocked_at, u.balance_satang,
            (SELECT count(*) FROM deposits d WHERE d.user_id = u.id AND d.status = 'paid')::int AS deposit_count,
            (SELECT COALESCE(sum(d.amount_satang), 0) FROM deposits d WHERE d.user_id = u.id AND d.status = 'paid')::bigint AS deposit_sum,
            (SELECT max(d.paid_at) FROM deposits d WHERE d.user_id = u.id AND d.status = 'paid') AS last_deposit_at,
            (SELECT COALESCE(sum(l.delta_satang), 0) FROM ledger l
               WHERE l.user_id = u.id AND l.reason = 'adjustment' AND l.delta_satang > 0)::bigint AS adjustment_sum,
            (SELECT COALESCE(sum(w.amount_satang), 0) FROM withdrawals w
               WHERE w.user_id = u.id AND w.status = 'paid' AND w.id <> $2)::bigint AS withdrawn_sum,
            (SELECT count(*) FROM withdrawals w WHERE w.user_id = u.id AND w.status = 'paid' AND w.id <> $2)::int AS paid_count,
            (SELECT avg(w.amount_satang) FROM withdrawals w
               WHERE w.user_id = u.id AND w.status = 'paid' AND w.id <> $2)::float8 AS avg_paid,
            (SELECT count(*) FROM withdrawals w
               WHERE w.user_id = u.id AND w.id <> $2 AND w.requested_at >= $3
                 AND w.status IN ('pending', 'approved', 'paid'))::int AS last24h,
            m.max_withdraw_satang AS max_withdraw
     FROM users u JOIN merchants m ON m.id = u.merchant_id
     WHERE u.id = $1 AND u.merchant_id = $4`,
    [withdrawal.user_id, withdrawal.id, now - 24 * HOUR_MS, merchantId],
  );
  return rows[0];
}

function level(score: number): RiskLevel {
  return score >= 40 ? "high" : score >= 15 ? "medium" : "low";
}

const baht = (satang: number) => `฿${formatBaht(satang)}`;

/** Looks at the customer's whole history to flag requests a human should read twice. */
export async function assessWithdrawal(
  merchantId: number,
  withdrawal: WithdrawalRow,
  now = Date.now(),
): Promise<WithdrawalRisk | null> {
  const row = await loadFootprint(merchantId, withdrawal, now);
  if (!row) return null;

  const footprint: CustomerFootprint = {
    accountAgeMs: now - Number(row.created_at),
    depositCount: Number(row.deposit_count),
    depositSatang: Number(row.deposit_sum),
    adjustmentSatang: Number(row.adjustment_sum),
    withdrawnSatang: Number(row.withdrawn_sum),
    paidWithdrawalCount: Number(row.paid_count),
    withdrawalsLast24h: Number(row.last24h),
    balanceSatang: Number(row.balance_satang),
    lastDepositAt: row.last_deposit_at === null ? null : Number(row.last_deposit_at),
  };
  const amount = Number(withdrawal.amount_satang);
  const checks: RiskCheck[] = [];
  const add = (key: string, label: string, status: RiskCheck["status"], detail: string) =>
    checks.push({ key, label, status, detail });

  add("blocked", "สถานะบัญชีลูกค้า", row.blocked_at ? "fail" : "pass", row.blocked_at ? "บัญชีนี้ถูกระงับอยู่" : "ปกติ ไม่ถูกระงับ");

  const earned = footprint.depositSatang - footprint.withdrawnSatang;
  if (footprint.depositSatang === 0) {
    add("covered", "ยอดถอนเทียบกับเงินที่ฝากจริง", "fail", "ลูกค้ายังไม่เคยฝากเงินจริงเลย เครดิตทั้งหมดมาจากการปรับยอด");
  } else if (amount > earned) {
    add(
      "covered",
      "ยอดถอนเทียบกับเงินที่ฝากจริง",
      "warn",
      `ฝากสะสม ${baht(footprint.depositSatang)} ถอนไปแล้ว ${baht(footprint.withdrawnSatang)} คงเหลือที่มาจากการฝากจริง ${baht(Math.max(earned, 0))} แต่ขอถอน ${baht(amount)}`,
    );
  } else {
    add(
      "covered",
      "ยอดถอนเทียบกับเงินที่ฝากจริง",
      "pass",
      `ฝากสะสม ${baht(footprint.depositSatang)} ถอนไปแล้ว ${baht(footprint.withdrawnSatang)} ยอดนี้อยู่ในส่วนที่ฝากจริง`,
    );
  }

  const adjustShare =
    footprint.adjustmentSatang + footprint.depositSatang > 0
      ? footprint.adjustmentSatang / (footprint.adjustmentSatang + footprint.depositSatang)
      : 0;
  if (footprint.adjustmentSatang > 0) {
    add(
      "adjusted",
      "เครดิตที่ทีมงานปรับให้",
      adjustShare >= 0.5 ? "warn" : "info",
      `ทีมงานเพิ่มเครดิตให้ ${baht(footprint.adjustmentSatang)} (${Math.round(adjustShare * 100)}% ของเครดิตที่ได้รับ)`,
    );
  }

  const ageHours = Math.floor(footprint.accountAgeMs / HOUR_MS);
  add(
    "age",
    "อายุบัญชี",
    footprint.accountAgeMs < NEW_ACCOUNT_MS ? "warn" : "pass",
    footprint.accountAgeMs < NEW_ACCOUNT_MS
      ? `เพิ่งสมัครเมื่อ ${ageHours} ชั่วโมงก่อน`
      : `สมัครมาแล้ว ${Math.floor(ageHours / 24)} วัน`,
  );

  const velocity = footprint.withdrawalsLast24h;
  add(
    "velocity",
    "ความถี่การถอนใน 24 ชั่วโมง",
    velocity >= 4 ? "fail" : velocity >= 2 ? "warn" : "pass",
    velocity === 0 ? "นี่คือคำขอเดียวใน 24 ชั่วโมง" : `มีคำขอถอนอื่นอีก ${velocity} รายการใน 24 ชั่วโมงที่ผ่านมา`,
  );

  if (footprint.paidWithdrawalCount === 0) {
    add("history", "ประวัติการถอน", "info", "ถอนครั้งแรกของลูกค้าคนนี้");
  } else {
    const average = Number(row.avg_paid ?? 0);
    const spike = average > 0 && amount > average * 3 && footprint.paidWithdrawalCount >= 3;
    add(
      "history",
      "ยอดเทียบกับประวัติการถอน",
      spike ? "warn" : "pass",
      spike
        ? `สูงกว่าค่าเฉลี่ยเดิม ${baht(Math.round(average))} มากกว่า 3 เท่า`
        : `เคยถอนสำเร็จ ${footprint.paidWithdrawalCount} ครั้ง ค่าเฉลี่ย ${baht(Math.round(average))}`,
    );
  }

  if (footprint.lastDepositAt !== null) {
    const gap = Number(withdrawal.requested_at) - footprint.lastDepositAt;
    const quick = gap >= 0 && gap < QUICK_WITHDRAW_MS;
    add(
      "quick",
      "ฝากแล้วขอถอนทันที",
      quick ? "warn" : "pass",
      quick ? `ขอถอนหลังฝากล่าสุดเพียง ${Math.max(1, Math.round(gap / 60_000))} นาที` : "ไม่ได้ขอถอนทันทีหลังฝาก",
    );
  }

  const nearLimit = amount >= Number(row.max_withdraw) * 0.8;
  if (nearLimit) add("limit", "เทียบกับวงเงินสูงสุด", "info", `ยอดนี้ใกล้เพดานต่อครั้ง ${baht(Number(row.max_withdraw))}`);

  const score = checks.reduce((sum, check) => sum + SCORE[check.status], 0);
  return { level: level(score), score, checks, footprint };
}

export interface WithdrawalSummary {
  waiting: number;
  waitingNetSatang: number;
  approvedNetSatang: number;
  paidTodayCount: number;
  paidTodaySatang: number;
  avgMinutesToDecide: number | null;
  newestId: number;
}

export async function getWithdrawalSummary(merchantId: number, startOfToday: number): Promise<WithdrawalSummary> {
  const { rows } = await query<{
    waiting: number;
    waiting_net: number;
    approved_net: number;
    paid_today: number;
    paid_today_sum: number;
    avg_decide_ms: number | null;
    newest_id: number;
  }>(
    `SELECT count(*) FILTER (WHERE status IN ('pending','approved'))::int AS waiting,
            COALESCE(sum(net_satang) FILTER (WHERE status = 'pending'), 0)::bigint AS waiting_net,
            COALESCE(sum(net_satang) FILTER (WHERE status = 'approved'), 0)::bigint AS approved_net,
            count(*) FILTER (WHERE status = 'paid' AND paid_at >= $2)::int AS paid_today,
            COALESCE(sum(net_satang) FILTER (WHERE status = 'paid' AND paid_at >= $2), 0)::bigint AS paid_today_sum,
            (avg(decided_at - requested_at) FILTER (WHERE decided_at IS NOT NULL AND requested_at >= $3))::float8 AS avg_decide_ms,
            COALESCE(max(id), 0)::bigint AS newest_id
     FROM withdrawals WHERE merchant_id = $1`,
    [merchantId, startOfToday, startOfToday - 7 * 86_400_000],
  );
  const row = rows[0];
  return {
    waiting: Number(row.waiting),
    waitingNetSatang: Number(row.waiting_net),
    approvedNetSatang: Number(row.approved_net),
    paidTodayCount: Number(row.paid_today),
    paidTodaySatang: Number(row.paid_today_sum),
    newestId: Number(row.newest_id),
    avgMinutesToDecide: row.avg_decide_ms === null ? null : Math.max(1, Math.round(Number(row.avg_decide_ms) / 60_000)),
  };
}
