import { query } from "@/shared/db";

export interface LedgerEntry {
  id: number;
  created_at: number;
  delta_satang: number;
  reason: string;
  user_name: string;
  user_id: number;
  note: string | null;
}

export const LEDGER_REASON_LABEL: Record<string, string> = {
  deposit: "ฝากเงิน",
  withdrawal: "ถอนเงิน",
  withdrawal_refund: "คืนเครดิตจากการถอน",
  adjustment: "ปรับยอดโดยร้าน",
};

export interface LedgerFilters {
  reason: string;
  q: string;
  from: number | null;
  to: number | null;
}

export const LEDGER_PAGE_SIZE = 30;

function whereClause(merchantId: number, f: LedgerFilters) {
  const params: unknown[] = [merchantId];
  const conds = ["l.merchant_id = $1"];
  if (f.reason && LEDGER_REASON_LABEL[f.reason]) {
    params.push(f.reason);
    conds.push(`l.reason = $${params.length}`);
  }
  if (f.q) {
    params.push(`%${f.q}%`);
    conds.push(
      `(u.username ILIKE $${params.length} OR u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length})`,
    );
  }
  if (f.from !== null) {
    params.push(f.from);
    conds.push(`l.created_at >= $${params.length}`);
  }
  if (f.to !== null) {
    params.push(f.to);
    conds.push(`l.created_at < $${params.length}`);
  }
  return { where: conds.join(" AND "), params };
}

export async function listLedger(merchantId: number, f: LedgerFilters, page: number, limit = LEDGER_PAGE_SIZE) {
  const { where, params } = whereClause(merchantId, f);
  const base = `FROM ledger l JOIN users u ON u.id = l.user_id WHERE ${where}`;
  const [rows, totals] = await Promise.all([
    query<LedgerEntry>(
      `SELECT l.id, l.created_at, l.delta_satang, l.reason, l.note, u.id AS user_id,
              u.first_name || ' ' || u.last_name AS user_name
       ${base} ORDER BY l.id DESC LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      params,
    ),
    query<{ count: number; credit: number; debit: number }>(
      `SELECT count(*), COALESCE(sum(l.delta_satang) FILTER (WHERE l.delta_satang > 0), 0)::bigint AS credit,
              COALESCE(-sum(l.delta_satang) FILTER (WHERE l.delta_satang < 0), 0)::bigint AS debit ${base}`,
      params,
    ),
  ]);
  const t = totals.rows[0];
  return { rows: rows.rows, total: Number(t.count), credit: Number(t.credit), debit: Number(t.debit) };
}

export async function getLiability(merchantId: number): Promise<{ balance: number; customers: number }> {
  const { rows } = await query<{ balance: number; customers: number }>(
    `SELECT COALESCE(sum(balance_satang), 0)::bigint AS balance, count(*) AS customers
     FROM users WHERE merchant_id = $1`,
    [merchantId],
  );
  return { balance: Number(rows[0].balance), customers: Number(rows[0].customers) };
}

export interface BillingMonth {
  month: string;
  deposits: number;
  volume: number;
  fee: number;
}

export async function listBilling(merchantId: number): Promise<BillingMonth[]> {
  const { rows } = await query<BillingMonth>(
    `SELECT to_char(to_timestamp(paid_at / 1000.0) AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM') AS month,
            count(*) AS deposits,
            COALESCE(sum(amount_satang), 0)::bigint AS volume,
            COALESCE(sum(platform_fee_satang), 0)::bigint AS fee
     FROM deposits WHERE merchant_id = $1 AND status = 'paid' AND paid_at IS NOT NULL
     GROUP BY 1 ORDER BY 1 DESC LIMIT 24`,
    [merchantId],
  );
  return rows.map((r) => ({
    month: r.month,
    deposits: Number(r.deposits),
    volume: Number(r.volume),
    fee: Number(r.fee),
  }));
}

export function parseLedgerFilters(
  raw: Record<string, string | string[] | undefined>,
): LedgerFilters & { page: number } {
  const one = (key: string) => (Array.isArray(raw[key]) ? raw[key]![0] : raw[key]) ?? "";
  const day = (value: string, offset: number) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const ms = Date.parse(`${value}T00:00:00+07:00`);
    return Number.isNaN(ms) ? null : ms + offset * 86_400_000;
  };
  return {
    reason: one("reason"),
    q: one("q").slice(0, 60),
    from: day(one("from"), 0),
    to: day(one("to"), 1),
    page: Math.max(1, Number(one("page")) || 1),
  };
}

function csvCell(value: string): string {
  // Spreadsheet formulas start with = + - @; plain numbers (including negative ones) are safe and must stay numbers.
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function csvResponse(name: string, header: string[], lines: string[][]): Response {
  const body = [header, ...lines].map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new Response(`﻿${body}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
