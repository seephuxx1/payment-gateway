import { BANGKOK_OFFSET_MS, DAY_MS, DIRECT_MATCH_KEY } from "@/config/constants";
import { query } from "@/shared/db";
import { SLIP_MATCH_KEY } from "@/features/deposits/constants/deposit-display";
import { PAYMENT_PAGE_SIZE } from "../constants/payment-filters";
import type { PaymentDetail, PaymentFilters, PaymentList, PaymentListRow } from "../models/payment.model";

function bangkokDayStart(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) - BANGKOK_OFFSET_MS;
}

function buildWhere(merchantId: number, filters: PaymentFilters, now: number) {
  const clauses = ["d.merchant_id = $1"];
  const params: unknown[] = [merchantId];
  const add = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (filters.q) {
    const like = add(`%${filters.q.replace(/[%_\\]/g, "\\$&")}%`);
    const parts = [
      `(u.first_name || ' ' || u.last_name) ILIKE ${like}`,
      `COALESCE(u.username, '') ILIKE ${like}`,
      `COALESCE(d.external_ref, '') ILIKE ${like}`,
      `('DP-' || lpad(d.id::text, 6, '0')) ILIKE ${like}`,
    ];
    const amount = Number(filters.q.replace(/[฿,\s]/g, ""));
    if (Number.isFinite(amount) && amount > 0) parts.push(`d.amount_satang = ${add(Math.round(amount * 100))}`);
    clauses.push(`(${parts.join(" OR ")})`);
  }

  if (filters.status === "pending") clauses.push(`d.status = 'pending' AND d.expires_at >= ${add(now)}`);
  else if (filters.status === "expired") {
    clauses.push(`(d.status = 'expired' OR (d.status = 'pending' AND d.expires_at < ${add(now)}))`);
  } else if (filters.status !== "all") clauses.push(`d.status = ${add(filters.status)}`);

  if (filters.method === "amount") clauses.push("d.match_key IS NULL");
  else if (filters.method === "sender")
    clauses.push(`d.match_key IS NOT NULL AND d.match_key NOT IN ('${DIRECT_MATCH_KEY}', '${SLIP_MATCH_KEY}')`);
  else if (filters.method === "direct") clauses.push(`d.match_key = '${DIRECT_MATCH_KEY}'`);
  else if (filters.method === "slip") clauses.push(`d.match_key = '${SLIP_MATCH_KEY}'`);

  if (filters.from) clauses.push(`d.created_at >= ${add(bangkokDayStart(filters.from))}`);
  if (filters.to) clauses.push(`d.created_at < ${add(bangkokDayStart(filters.to) + DAY_MS)}`);

  return { where: clauses.join(" AND "), params };
}

export async function listPayments(
  merchantId: number,
  filters: PaymentFilters,
  options: { limit?: number; paged?: boolean } = {},
): Promise<PaymentList> {
  const now = Date.now();
  const { where, params } = buildWhere(merchantId, filters, now);
  const pageSize = options.limit ?? PAYMENT_PAGE_SIZE;

  const summary = await query<{ total: number; paid_count: number; paid_sum: number }>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE d.status = 'paid')::int AS paid_count,
            COALESCE(sum(d.amount_satang) FILTER (WHERE d.status = 'paid'), 0)::bigint AS paid_sum
     FROM deposits d JOIN users u ON u.id = d.user_id WHERE ${where}`,
    params,
  );
  const { total, paid_count, paid_sum } = summary.rows[0];
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = options.paged === false ? 1 : Math.min(filters.page, pageCount);
  const offset = options.paged === false ? 0 : (page - 1) * pageSize;

  const { rows } = await query<PaymentListRow>(
    `SELECT d.*, u.first_name, u.last_name, u.username
     FROM deposits d JOIN users u ON u.id = d.user_id
     WHERE ${where}
     ORDER BY d.id DESC
     LIMIT ${pageSize} OFFSET ${offset}`,
    params,
  );

  return { now, rows, total, paidCount: paid_count, paidSatang: paid_sum, page, pageSize, pageCount };
}

export async function getPaymentDetail(merchantId: number, id: number): Promise<PaymentDetail | null> {
  const { rows } = await query<PaymentDetail["deposit"] & PaymentDetail["customer"] & { user_row_id: number }>(
    `SELECT d.*, u.id AS user_row_id, u.first_name, u.last_name, u.username, u.bank, u.account_no, u.balance_satang
     FROM deposits d JOIN users u ON u.id = d.user_id
     WHERE d.merchant_id = $1 AND d.id = $2`,
    [merchantId, id],
  );
  const row = rows[0];
  if (!row) return null;

  const [events, ledger] = await Promise.all([
    query<{ id: number; raw_text: string; received_at: number; note: string | null }>(
      `SELECT id, raw_text, received_at, note FROM bank_events
       WHERE merchant_id = $1 AND deposit_id = $2 ORDER BY id DESC LIMIT 1`,
      [merchantId, id],
    ),
    query<{ delta_satang: number }>(
      "SELECT delta_satang FROM ledger WHERE merchant_id = $1 AND deposit_id = $2 ORDER BY id DESC LIMIT 1",
      [merchantId, id],
    ),
  ]);

  return {
    now: Date.now(),
    deposit: row,
    customer: {
      id: row.user_row_id,
      first_name: row.first_name,
      last_name: row.last_name,
      username: row.username,
      bank: row.bank,
      account_no: row.account_no,
      balance_satang: row.balance_satang,
    },
    event: events.rows[0] ?? null,
    ledgerSatang: ledger.rows[0]?.delta_satang ?? null,
  };
}
