import { ROUTES } from "@/config/constants";
import type { Permission } from "@/config/permissions";
import { query } from "@/shared/db";

export type FeedKind = "deposit" | "withdrawal" | "unmatched";

export interface FeedItem {
  id: string;
  kind: FeedKind;
  title: string;
  detail: string;
  amountSatang: number;
  at: number;
  href: string;
}

const FEED_LIMIT = 8;

/** Latest money movements of a shop, newest first, limited to what the member may see. */
export async function getLiveFeed(merchantId: number, can: (p: Permission) => boolean): Promise<FeedItem[]> {
  const parts: Promise<FeedItem[]>[] = [];

  if (can("payments.read")) {
    parts.push(
      query<{ id: number; amount_satang: number; paid_at: number; first_name: string; last_name: string }>(
        `SELECT d.id, d.amount_satang, d.paid_at, u.first_name, u.last_name
         FROM deposits d JOIN users u ON u.id = d.user_id
         WHERE d.merchant_id = $1 AND d.status = 'paid' AND d.paid_at IS NOT NULL
         ORDER BY d.paid_at DESC LIMIT ${FEED_LIMIT}`,
        [merchantId],
      ).then(({ rows }) =>
        rows.map((row) => ({
          id: `d${row.id}`,
          kind: "deposit" as const,
          title: `${row.first_name} ${row.last_name}`,
          detail: "ฝากเงินสำเร็จ",
          amountSatang: Number(row.amount_satang),
          at: Number(row.paid_at),
          href: `${ROUTES.adminPayments}/${row.id}`,
        })),
      ),
    );
  }

  if (can("withdrawals.read")) {
    parts.push(
      query<{
        id: number;
        amount_satang: number;
        requested_at: number;
        status: string;
        first_name: string;
        last_name: string;
      }>(
        `SELECT w.id, w.amount_satang, w.requested_at, w.status, u.first_name, u.last_name
         FROM withdrawals w JOIN users u ON u.id = w.user_id
         WHERE w.merchant_id = $1 ORDER BY w.requested_at DESC LIMIT ${FEED_LIMIT}`,
        [merchantId],
      ).then(({ rows }) =>
        rows.map((row) => ({
          id: `w${row.id}-${row.status}`,
          kind: "withdrawal" as const,
          title: `${row.first_name} ${row.last_name}`,
          detail: row.status === "paid" ? "ถอนเงินแล้ว" : "ขอถอนเครดิต",
          amountSatang: Number(row.amount_satang),
          at: Number(row.requested_at),
          href: ROUTES.adminWithdrawals,
        })),
      ),
    );
  }

  if (can("review.manage")) {
    parts.push(
      query<{ id: number; amount_satang: number; received_at: number }>(
        `SELECT id, amount_satang, received_at FROM bank_events
         WHERE merchant_id = $1 AND status = 'unmatched' AND kind = 'deposit'
         ORDER BY received_at DESC LIMIT ${FEED_LIMIT}`,
        [merchantId],
      ).then(({ rows }) =>
        rows.map((row) => ({
          id: `e${row.id}`,
          kind: "unmatched" as const,
          title: "เงินเข้าที่ยังไม่ทราบเจ้าของ",
          detail: "รอตรวจสอบ",
          amountSatang: Number(row.amount_satang),
          at: Number(row.received_at),
          href: ROUTES.adminReview,
        })),
      ),
    );
  }

  const items = (await Promise.all(parts)).flat();
  return items.sort((a, b) => b.at - a.at).slice(0, FEED_LIMIT);
}
