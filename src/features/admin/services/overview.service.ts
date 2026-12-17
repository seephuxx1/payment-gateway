import { BANGKOK_OFFSET_MS, DAY_MS } from "@/config/constants";
import type { BankEventRow } from "@/features/bank-events/models/bank-event.model";
import { query } from "@/shared/db";
import type { Overview, VolumePoint, VolumeRange } from "../models/overview.model";

const HOUR_MS = 3_600_000;
const ATTENTION_ROWS = 5;
const MATCH_WINDOW_DAYS = 30;

const RANGE_BUCKETS: Record<VolumeRange, { size: number; count: number }> = {
  "24h": { size: HOUR_MS, count: 24 },
  "7d": { size: DAY_MS, count: 7 },
  "30d": { size: DAY_MS, count: 30 },
};

interface StatsRow {
  customers: number;
  total_balance: number;
  today_sum: number;
  today_count: number;
  yesterday_sum: number;
  month_sum: number;
  month_count: number;
  withdrawn_sum: number;
  withdrawn_count: number;
  pending: number;
  unmatched: number;
  matched_events: number;
  unmatched_events: number;
}

function startOfDayBangkok(now: number): number {
  return Math.floor((now + BANGKOK_OFFSET_MS) / DAY_MS) * DAY_MS - BANGKOK_OFFSET_MS;
}

function startOfMonthBangkok(now: number): number {
  const local = new Date(now + BANGKOK_OFFSET_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - BANGKOK_OFFSET_MS;
}

function formatBucketLabel(startMs: number, size: number): string {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    ...(size === HOUR_MS ? { hour: "2-digit", minute: "2-digit", hour12: false } : { day: "numeric", month: "short" }),
  }).format(new Date(startMs));
}

async function getVolumeSeries(merchantId: number, range: VolumeRange, now = Date.now()): Promise<Overview["volume"]> {
  const { size, count } = RANGE_BUCKETS[range];
  const lastBucket = Math.floor((now + BANGKOK_OFFSET_MS) / size);
  const firstBucket = lastBucket - (count - 1);
  const firstStart = firstBucket * size - BANGKOK_OFFSET_MS;

  const { rows } = await query<{ bucket: number; total: number; n: number }>(
    `SELECT floor((paid_at + $2) / $3)::bigint AS bucket,
            COALESCE(sum(amount_satang), 0)::bigint AS total,
            count(*)::int AS n
     FROM deposits
     WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $4
     GROUP BY 1`,
    [merchantId, BANGKOK_OFFSET_MS, size, firstStart],
  );
  const byBucket = new Map(rows.map((row) => [row.bucket, row]));

  const points: VolumePoint[] = [];
  for (let bucket = firstBucket; bucket <= lastBucket; bucket++) {
    const hit = byBucket.get(bucket);
    const startMs = bucket * size - BANGKOK_OFFSET_MS;
    points.push({
      label: formatBucketLabel(startMs, size),
      startMs,
      totalSatang: hit?.total ?? 0,
      count: hit?.n ?? 0,
    });
  }
  return {
    range,
    points,
    totalSatang: points.reduce((sum, point) => sum + point.totalSatang, 0),
    count: points.reduce((sum, point) => sum + point.count, 0),
  };
}

export async function getOverview(merchantId: number, range: VolumeRange): Promise<Overview> {
  const now = Date.now();
  const today = startOfDayBangkok(now);
  const yesterday = today - DAY_MS;
  const month = startOfMonthBangkok(now);
  const matchSince = now - MATCH_WINDOW_DAYS * DAY_MS;

  const [stats, events, volume, hourly] = await Promise.all([
    query<StatsRow>(
      `SELECT
         (SELECT count(*) FROM users WHERE merchant_id = $1)::int AS customers,
         (SELECT COALESCE(sum(balance_satang), 0) FROM users WHERE merchant_id = $1)::bigint AS total_balance,
         (SELECT COALESCE(sum(amount_satang), 0) FROM deposits
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2)::bigint AS today_sum,
         (SELECT count(*) FROM deposits
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2)::int AS today_count,
         (SELECT COALESCE(sum(amount_satang), 0) FROM deposits
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $3 AND paid_at < $2)::bigint AS yesterday_sum,
         (SELECT COALESCE(sum(amount_satang), 0) FROM deposits
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $4)::bigint AS month_sum,
         (SELECT count(*) FROM deposits
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $4)::int AS month_count,
         (SELECT count(*) FROM deposits
            WHERE merchant_id = $1 AND status = 'pending' AND expires_at >= $5)::int AS pending,
         (SELECT COALESCE(sum(net_satang), 0) FROM withdrawals
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2)::bigint AS withdrawn_sum,
         (SELECT count(*) FROM withdrawals
            WHERE merchant_id = $1 AND status = 'paid' AND paid_at >= $2)::int AS withdrawn_count,
         (SELECT count(*) FROM bank_events WHERE merchant_id = $1 AND status = 'unmatched')::int AS unmatched,
         (SELECT count(*) FROM bank_events
            WHERE merchant_id = $1 AND kind = 'deposit' AND status = 'matched' AND received_at >= $6)::int AS matched_events,
         (SELECT count(*) FROM bank_events
            WHERE merchant_id = $1 AND kind = 'deposit' AND status = 'unmatched' AND received_at >= $6)::int AS unmatched_events`,
      [merchantId, today, yesterday, month, now, matchSince],
    ),
    query<BankEventRow>(
      `SELECT id, kind, amount_satang, raw_text, received_at, status, note, deposit_id
       FROM bank_events WHERE merchant_id = $1 AND status = 'unmatched'
       ORDER BY id DESC LIMIT $2`,
      [merchantId, ATTENTION_ROWS],
    ),
    getVolumeSeries(merchantId, range, now),
    range === "24h" ? null : getVolumeSeries(merchantId, "24h", now),
  ]);

  const row = stats.rows[0];
  const eventTotal = row.matched_events + row.unmatched_events;
  return {
    now,
    customers: row.customers,
    totalBalanceSatang: row.total_balance,
    today: { satang: row.today_sum, count: row.today_count },
    yesterdaySatang: row.yesterday_sum,
    month: { satang: row.month_sum, count: row.month_count },
    withdrawnToday: { satang: Number(row.withdrawn_sum), count: row.withdrawn_count },
    pending: row.pending,
    unmatched: row.unmatched,
    autoMatchRate: eventTotal === 0 ? null : Math.round((row.matched_events / eventTotal) * 100),
    attentionEvents: events.rows,
    volume,
    hourly: (hourly ?? volume).points,
  };
}
