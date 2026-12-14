import { BANGKOK_OFFSET_MS, DAY_MS } from "@/config/constants";
import { query } from "@/shared/db";
import type { Breakdown, DayRow, PeriodTotals, PersonRow, RangeKey, Report, ReportRange } from "../models/report.model";

const MAX_DAYS = 366;
const TZ = "Asia/Bangkok";
const dayOf = (column: string) => `to_char(to_timestamp(${column} / 1000.0) AT TIME ZONE '${TZ}', 'YYYY-MM-DD')`;

export function startOfDay(ms: number): number {
  return Math.floor((ms + BANGKOK_OFFSET_MS) / DAY_MS) * DAY_MS - BANGKOK_OFFSET_MS;
}

function startOfMonth(ms: number, monthOffset = 0): number {
  const d = new Date(ms + BANGKOK_OFFSET_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monthOffset, 1) - BANGKOK_OFFSET_MS;
}

const dateText = (ms: number) =>
  new Intl.DateTimeFormat("th-TH", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(
    new Date(ms),
  );

function label(from: number, to: number): string {
  const last = to - DAY_MS;
  return last <= from ? dateText(from) : `${dateText(from)} – ${dateText(last)}`;
}

function parseDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00+07:00`);
  return Number.isNaN(ms) ? null : ms;
}

/** Reads ?range=… (and from/to for a custom range). Defaults to the last 7 days. */
export function parseRange(raw: Record<string, string | string[] | undefined>, now: number): ReportRange {
  const one = (key: string) => (Array.isArray(raw[key]) ? raw[key]![0] : raw[key]) ?? "";
  const today = startOfDay(now);
  const key = (["today", "yesterday", "7d", "30d", "month", "lastmonth", "custom"] as RangeKey[]).find(
    (k) => k === one("range"),
  );

  const make = (k: RangeKey, from: number, to: number): ReportRange => ({ key: k, from, to, label: label(from, to) });
  switch (key) {
    case "today":
      return make("today", today, today + DAY_MS);
    case "yesterday":
      return make("yesterday", today - DAY_MS, today);
    case "30d":
      return make("30d", today - 29 * DAY_MS, today + DAY_MS);
    case "month":
      return make("month", startOfMonth(now), today + DAY_MS);
    case "lastmonth":
      return make("lastmonth", startOfMonth(now, -1), startOfMonth(now));
    case "custom": {
      const from = parseDay(one("from"));
      const last = parseDay(one("to"));
      if (from !== null && last !== null && last >= from) {
        return make("custom", from, Math.min(last + DAY_MS, from + MAX_DAYS * DAY_MS));
      }
      break;
    }
  }
  return make("7d", today - 6 * DAY_MS, today + DAY_MS);
}

const n = (value: unknown) => Number(value ?? 0);

/** The same length of time directly before this range, for "vs previous period". */
function previousRange(range: ReportRange): { from: number; to: number } {
  const length = range.to - range.from;
  return { from: range.from - length, to: range.from };
}

async function dailyRows(merchantId: number, from: number, to: number): Promise<DayRow[]> {
  const params = [merchantId, from, to];
  const [deposits, withdrawals, adjustments] = await Promise.all([
    query<{ day: string; n: string; amount: string; fee: string }>(
      `SELECT ${dayOf("paid_at")} AS day, count(*) AS n, COALESCE(sum(amount_satang), 0) AS amount,
              COALESCE(sum(platform_fee_satang), 0) AS fee
       FROM deposits WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1`,
      params,
    ),
    query<{ day: string; n: string; gross: string; net: string; fee: string }>(
      `SELECT ${dayOf("paid_at")} AS day, count(*) AS n, COALESCE(sum(amount_satang), 0) AS gross,
              COALESCE(sum(net_satang), 0) AS net, COALESCE(sum(fee_satang), 0) AS fee
       FROM withdrawals WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1`,
      params,
    ),
    query<{ day: string; removed: string; given: string }>(
      `SELECT ${dayOf("created_at")} AS day,
              COALESCE(-sum(delta_satang) FILTER (WHERE delta_satang < 0), 0) AS removed,
              COALESCE(sum(delta_satang) FILTER (WHERE delta_satang > 0), 0) AS given
       FROM ledger WHERE merchant_id = $1 AND reason = 'adjustment' AND created_at >= $2 AND created_at < $3 GROUP BY 1`,
      params,
    ),
  ]);

  const rows = new Map<string, DayRow>();
  for (let t = from; t < to; t += DAY_MS) {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(t));
    rows.set(day, {
      day,
      depositCount: 0,
      deposits: 0,
      platformFees: 0,
      withdrawalCount: 0,
      withdrawalsGross: 0,
      withdrawalsNet: 0,
      withdrawalFees: 0,
      creditRemoved: 0,
      creditGiven: 0,
    });
  }
  for (const r of deposits.rows) {
    const row = rows.get(r.day);
    if (row) Object.assign(row, { depositCount: n(r.n), deposits: n(r.amount), platformFees: n(r.fee) });
  }
  for (const r of withdrawals.rows) {
    const row = rows.get(r.day);
    if (row) {
      Object.assign(row, {
        withdrawalCount: n(r.n),
        withdrawalsGross: n(r.gross),
        withdrawalsNet: n(r.net),
        withdrawalFees: n(r.fee),
      });
    }
  }
  for (const r of adjustments.rows) {
    const row = rows.get(r.day);
    if (row) Object.assign(row, { creditRemoved: n(r.removed), creditGiven: n(r.given) });
  }
  return [...rows.values()];
}

export function sumDays(days: DayRow[]): PeriodTotals {
  const total: PeriodTotals = {
    depositCount: 0,
    deposits: 0,
    platformFees: 0,
    withdrawalCount: 0,
    withdrawalsGross: 0,
    withdrawalsNet: 0,
    withdrawalFees: 0,
    creditRemoved: 0,
    creditGiven: 0,
  };
  for (const day of days) {
    for (const key of Object.keys(total) as (keyof PeriodTotals)[]) total[key] += day[key];
  }
  return total;
}

/** Cash that really moved: deposits received minus the money paid out to customers. */
export const netCash = (t: PeriodTotals) => t.deposits - t.withdrawalsNet;

/**
 * What the shop earned: fees kept on withdrawals, plus credit it removed from customers (adjustments down), minus credit
 * it gave away (adjustments up) and the platform's fee on deposits.
 */
export const estimatedProfit = (t: PeriodTotals) => t.withdrawalFees + t.creditRemoved - t.creditGiven - t.platformFees;

async function totalsOnly(merchantId: number, from: number, to: number): Promise<PeriodTotals> {
  return sumDays(await dailyRows(merchantId, from, to));
}

function methodLabel(key: string): string {
  return (
    {
      amount: "ตรงยอดสตางค์",
      sender: "ตรวจผู้โอน",
      direct: "โอนตรงจากบัญชีลูกค้า",
      manual: "ยืนยันโดยทีมงาน",
      slip: "เติมจากสลิป (LINE)",
    }[key] ?? key
  );
}

export async function getReport(merchantId: number, range: ReportRange, now: number): Promise<Report> {
  const { from, to } = range;
  const prev = previousRange(range);
  const p = [merchantId, from, to];

  const [
    days,
    previous,
    funnel,
    amounts,
    methods,
    receivers,
    hours,
    wStatus,
    wTimes,
    wVia,
    newCustomers,
    activeDepositors,
    topDepositors,
    topWithdrawers,
    outflow,
    liability,
    openW,
    unmatched,
  ] = await Promise.all([
    dailyRows(merchantId, from, to),
    totalsOnly(merchantId, prev.from, prev.to),
    query<{ status: string; n: string }>(
      `SELECT CASE WHEN status = 'pending' AND expires_at < $4 THEN 'expired' ELSE status END AS status, count(*) AS n
       FROM deposits WHERE merchant_id = $1 AND created_at >= $2 AND created_at < $3
         AND COALESCE(match_key, '') <> 'direct' GROUP BY 1`,
      [...p, now],
    ),
    query<{ avg: string; max: string; minutes: string | null }>(
      `SELECT COALESCE(avg(amount_satang), 0) AS avg, COALESCE(max(amount_satang), 0) AS max,
              avg((paid_at - created_at) / 60000.0) FILTER (WHERE COALESCE(match_key, '') <> 'direct') AS minutes
       FROM deposits WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3`,
      p,
    ),
    query<{ key: string; n: string; amount: string }>(
      `SELECT CASE WHEN match_key IS NULL THEN 'amount' WHEN match_key IN ('direct', 'manual', 'slip') THEN match_key
                   ELSE 'sender' END AS key, count(*) AS n, sum(amount_satang) AS amount
       FROM deposits WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1
       ORDER BY 3 DESC`,
      p,
    ),
    query<{ label: string; n: string; amount: string }>(
      `SELECT COALESCE(r.label, 'ไม่ระบุบัญชี') AS label, count(*) AS n, sum(d.amount_satang) AS amount
       FROM deposits d LEFT JOIN receiver_accounts r ON r.id = d.receiver_id
       WHERE d.merchant_id = $1 AND d.status = 'paid' AND d.paid_at >= $2 AND d.paid_at < $3 GROUP BY 1 ORDER BY 3 DESC`,
      p,
    ),
    query<{ hour: number; n: string; amount: string }>(
      `SELECT extract(hour FROM to_timestamp(paid_at / 1000.0) AT TIME ZONE '${TZ}')::int AS hour, count(*) AS n,
              sum(amount_satang) AS amount
       FROM deposits WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1`,
      p,
    ),
    query<{ status: string; n: string; amount: string }>(
      `SELECT status, count(*) AS n, sum(amount_satang) AS amount FROM withdrawals
       WHERE merchant_id = $1 AND requested_at >= $2 AND requested_at < $3 GROUP BY 1`,
      p,
    ),
    query<{ decide: string | null; pay: string | null }>(
      `SELECT avg((decided_at - requested_at) / 60000.0) FILTER (WHERE decided_at IS NOT NULL) AS decide,
              avg((paid_at - requested_at) / 60000.0) FILTER (WHERE status = 'paid') AS pay
       FROM withdrawals WHERE merchant_id = $1 AND requested_at >= $2 AND requested_at < $3`,
      p,
    ),
    query<{ via: string | null; n: string }>(
      `SELECT paid_via AS via, count(*) AS n FROM withdrawals
       WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1`,
      p,
    ),
    query<{ n: string }>(
      "SELECT count(*) AS n FROM users WHERE merchant_id = $1 AND created_at >= $2 AND created_at < $3",
      p,
    ),
    query<{ n: string }>(
      `SELECT count(DISTINCT user_id) AS n FROM deposits
       WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3`,
      p,
    ),
    query<PersonRow & { n: string; amount: string }>(
      `SELECT u.id AS "userId", u.first_name || ' ' || u.last_name AS name, count(*) AS n, sum(d.amount_satang) AS amount
       FROM deposits d JOIN users u ON u.id = d.user_id
       WHERE d.merchant_id = $1 AND d.status = 'paid' AND d.paid_at >= $2 AND d.paid_at < $3
       GROUP BY u.id ORDER BY sum(d.amount_satang) DESC LIMIT 10`,
      p,
    ),
    query<PersonRow & { n: string; amount: string }>(
      `SELECT u.id AS "userId", u.first_name || ' ' || u.last_name AS name, count(*) AS n, sum(w.net_satang) AS amount
       FROM withdrawals w JOIN users u ON u.id = w.user_id
       WHERE w.merchant_id = $1 AND w.status = 'paid' AND w.paid_at >= $2 AND w.paid_at < $3
       GROUP BY u.id ORDER BY sum(w.net_satang) DESC LIMIT 10`,
      p,
    ),
    query<PersonRow & { n: string; amount: string }>(
      `WITH dep AS (
         SELECT user_id, sum(amount_satang) AS s FROM deposits
         WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1),
       wd AS (
         SELECT user_id, sum(net_satang) AS s, count(*) AS c FROM withdrawals
         WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2 AND paid_at < $3 GROUP BY 1)
       SELECT u.id AS "userId", u.first_name || ' ' || u.last_name AS name, wd.c AS n, wd.s - COALESCE(dep.s, 0) AS amount
       FROM wd JOIN users u ON u.id = wd.user_id LEFT JOIN dep ON dep.user_id = wd.user_id
       WHERE wd.s > COALESCE(dep.s, 0) ORDER BY amount DESC LIMIT 10`,
      p,
    ),
    query<{ balance: string; customers: string }>(
      "SELECT COALESCE(sum(balance_satang), 0) AS balance, count(*) AS customers FROM users WHERE merchant_id = $1",
      [merchantId],
    ),
    query<{ n: string; net: string }>(
      `SELECT count(*) AS n, COALESCE(sum(net_satang), 0) AS net FROM withdrawals
       WHERE merchant_id = $1 AND status IN ('pending', 'approved')`,
      [merchantId],
    ),
    query<{ n: string; amount: string }>(
      `SELECT count(*) AS n, COALESCE(sum(amount_satang), 0) AS amount FROM bank_events
       WHERE merchant_id = $1 AND kind = 'deposit' AND status = 'unmatched' AND received_at >= $2 AND received_at < $3`,
      p,
    ),
  ]);

  const count = (status: string) => n(funnel.rows.find((r) => r.status === status)?.n);
  const people = (rows: (PersonRow & { n: string; amount: string })[]): PersonRow[] =>
    rows.map((r) => ({ userId: n(r.userId), name: r.name, count: n(r.n), amount: n(r.amount) }));
  const hourRows = Array.from({ length: 24 }, (_, hour) => {
    const found = hours.rows.find((r) => r.hour === hour);
    return { hour, count: n(found?.n), amount: n(found?.amount) };
  });
  const byMethod: Breakdown[] = methods.rows.map((r) => ({
    label: methodLabel(r.key),
    count: n(r.n),
    amount: n(r.amount),
  }));
  const via = (key: string) => n(wVia.rows.find((r) => r.via === key)?.n);
  const minutes = (value: string | null | undefined) =>
    value === null || value === undefined ? null : Math.round(n(value));

  return {
    range,
    totals: sumDays(days),
    previous,
    days,
    deposits: {
      created: funnel.rows.reduce((sum, r) => sum + n(r.n), 0),
      paid: count("paid"),
      expired: count("expired"),
      cancelled: count("cancelled"),
      waiting: count("pending"),
      avgSatang: Math.round(n(amounts.rows[0].avg)),
      maxSatang: n(amounts.rows[0].max),
      avgMinutesToPay: minutes(amounts.rows[0].minutes),
      byMethod,
      byReceiver: receivers.rows.map((r) => ({ label: r.label, count: n(r.n), amount: n(r.amount) })),
      byHour: hourRows,
    },
    withdrawals: {
      requested: wStatus.rows.reduce((sum, r) => sum + n(r.n), 0),
      requestedSatang: wStatus.rows.reduce((sum, r) => sum + n(r.amount), 0),
      byStatus: wStatus.rows.map((r) => ({ status: r.status, count: n(r.n), amount: n(r.amount) })),
      paidAuto: via("auto"),
      paidManual: via("manual"),
      avgMinutesToDecide: minutes(wTimes.rows[0].decide),
      avgMinutesToPay: minutes(wTimes.rows[0].pay),
    },
    customers: {
      newCustomers: n(newCustomers.rows[0].n),
      activeDepositors: n(activeDepositors.rows[0].n),
      topDepositors: people(topDepositors.rows),
      topWithdrawers: people(topWithdrawers.rows),
      netOutflow: people(outflow.rows),
    },
    now: {
      liabilitySatang: n(liability.rows[0].balance),
      customers: n(liability.rows[0].customers),
      openWithdrawals: n(openW.rows[0].n),
      openWithdrawalsSatang: n(openW.rows[0].net),
      unmatchedCount: n(unmatched.rows[0].n),
      unmatchedSatang: n(unmatched.rows[0].amount),
    },
  };
}
