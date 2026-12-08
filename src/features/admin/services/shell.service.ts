import { ROUTES } from "@/config/constants";
import type { Permission } from "@/config/permissions";
import { countReviewItems } from "@/features/review";
import { countPendingWithdrawals } from "@/features/withdrawals";
import { getMoneyCheck } from "@/features/line";
import { query } from "@/shared/db";

export interface NotificationItem {
  id: string;
  tone: "amber" | "rose" | "slate";
  title: string;
  detail: string;
  href: string;
}

export interface ShellCounts {
  review: number;
  withdrawals: number;
}

export async function getShellCounts(merchantId: number, can: (p: Permission) => boolean): Promise<ShellCounts> {
  const [review, withdrawals] = await Promise.all([
    can("review.manage") ? countReviewItems(merchantId) : Promise.resolve(0),
    can("withdrawals.read") ? countPendingWithdrawals(merchantId) : Promise.resolve({ pending: 0, approved: 0 }),
  ]);
  return { review, withdrawals: typeof withdrawals === "number" ? 0 : withdrawals.pending + withdrawals.approved };
}

export async function getNotifications(
  merchantId: number,
  can: (p: Permission) => boolean,
): Promise<NotificationItem[]> {
  const items: NotificationItem[] = [];
  const counts = await getShellCounts(merchantId, can);

  if (counts.review > 0) {
    items.push({
      id: "review",
      tone: "amber",
      title: `เงินเข้าที่รอตรวจสอบ ${counts.review} รายการ`,
      detail: "ระบบจับคู่กับลูกค้าไม่ได้ เลือกลูกค้าเพื่อเติมเงินให้",
      href: ROUTES.adminReview,
    });
  }
  if (counts.withdrawals > 0) {
    items.push({
      id: "withdrawals",
      tone: "amber",
      title: `คำขอถอนที่ต้องจัดการ ${counts.withdrawals} รายการ`,
      detail: "รอตรวจสอบหรือรอโอนเงินให้ลูกค้า",
      href: ROUTES.adminWithdrawals,
    });
  }

  const check = await getMoneyCheck(merchantId);
  if (check.kind === "token_expired" || check.kind === "silent" || check.kind === "stale_build") {
    items.push({ id: "line", tone: "rose", title: check.label, detail: check.detail, href: ROUTES.adminAccounts });
  } else if (check.kind === "expiring") {
    items.push({
      id: "line",
      tone: "amber",
      title: "การเชื่อมต่อใกล้หมดอายุ",
      detail: check.detail,
      href: ROUTES.adminAccounts,
    });
  }

  if (can("webhooks.manage")) {
    const failed = await query<{ n: number }>(
      "SELECT count(*)::int AS n FROM webhook_deliveries WHERE merchant_id = $1 AND state = 'failed' AND created_at >= $2",
      [merchantId, Date.now() - 86_400_000],
    );
    if (failed.rows[0].n > 0) {
      items.push({
        id: "webhooks",
        tone: "rose",
        title: `Webhook ส่งไม่สำเร็จ ${failed.rows[0].n} รายการใน 24 ชม.`,
        detail: "ตรวจ URL ของเว็บคุณแล้วกดส่งซ้ำ",
        href: ROUTES.adminWebhooks,
      });
    }
  }
  return items;
}

export interface SearchHit {
  type: "ธุรกรรม" | "ลูกค้า" | "คำขอถอน";
  label: string;
  sub: string;
  href: string;
}

export async function searchEverything(
  merchantId: number,
  text: string,
  can: (p: Permission) => boolean,
): Promise<SearchHit[]> {
  const clean = text.trim().slice(0, 60);
  if (clean.length < 2) return [];
  const like = `%${clean.replace(/[%_\\]/g, "\\$&")}%`;
  const hits: SearchHit[] = [];

  if (can("payments.read")) {
    const { rows } = await query<{
      id: number;
      amount_satang: number;
      status: string;
      first_name: string;
      last_name: string;
      external_ref: string | null;
    }>(
      `SELECT d.id, d.amount_satang, d.status, d.external_ref, u.first_name, u.last_name
       FROM deposits d JOIN users u ON u.id = d.user_id
       WHERE d.merchant_id = $1 AND (('DP-' || lpad(d.id::text, 6, '0')) ILIKE $2 OR COALESCE(d.external_ref, '') ILIKE $2
         OR (u.first_name || ' ' || u.last_name) ILIKE $2)
       ORDER BY d.id DESC LIMIT 5`,
      [merchantId, like],
    );
    for (const row of rows) {
      hits.push({
        type: "ธุรกรรม",
        label: `DP-${String(row.id).padStart(6, "0")} · ฿${(row.amount_satang / 100).toFixed(2)}`,
        sub: `${row.first_name} ${row.last_name}${row.external_ref ? ` · ${row.external_ref}` : ""} · ${row.status}`,
        href: `${ROUTES.adminPayments}/${row.id}`,
      });
    }
  }
  if (can("customers.read")) {
    const { rows } = await query<{
      id: number;
      first_name: string;
      last_name: string;
      username: string | null;
      account_no: string;
    }>(
      `SELECT id, first_name, last_name, username, account_no FROM users
       WHERE merchant_id = $1 AND ((first_name || ' ' || last_name) ILIKE $2 OR COALESCE(username, '') ILIKE $2 OR account_no LIKE $2)
       ORDER BY id DESC LIMIT 5`,
      [merchantId, like],
    );
    for (const row of rows) {
      hits.push({
        type: "ลูกค้า",
        label: `${row.first_name} ${row.last_name}`,
        sub: `${row.username ? `@${row.username} · ` : ""}•••• ${row.account_no.slice(-4)}`,
        href: `${ROUTES.adminCustomers}/${row.id}`,
      });
    }
  }
  if (can("withdrawals.read")) {
    const { rows } = await query<{
      id: number;
      amount_satang: number;
      status: string;
      first_name: string;
      last_name: string;
    }>(
      `SELECT w.id, w.amount_satang, w.status, u.first_name, u.last_name
       FROM withdrawals w JOIN users u ON u.id = w.user_id
       WHERE w.merchant_id = $1 AND (('WD-' || lpad(w.id::text, 6, '0')) ILIKE $2 OR (u.first_name || ' ' || u.last_name) ILIKE $2)
       ORDER BY w.id DESC LIMIT 4`,
      [merchantId, like],
    );
    for (const row of rows) {
      hits.push({
        type: "คำขอถอน",
        label: `WD-${String(row.id).padStart(6, "0")} · ฿${(row.amount_satang / 100).toFixed(2)}`,
        sub: `${row.first_name} ${row.last_name} · ${row.status}`,
        href: `${ROUTES.adminWithdrawals}?status=all&q=${encodeURIComponent(`WD-${String(row.id).padStart(6, "0")}`)}`,
      });
    }
  }
  return hits;
}
