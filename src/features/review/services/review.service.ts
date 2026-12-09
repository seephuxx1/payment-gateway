import { aliasToLearn } from "@/features/bank-events/services/sender-match.service";
import { MONEY_LOCK_ID } from "@/config/constants";
import { recordAudit, type AuditActor } from "@/features/audit";
import type { BankEventRow } from "@/features/bank-events/models/bank-event.model";
import { MANUAL_MATCH_KEY, referenceOf } from "@/features/deposits/constants/deposit-display";
import type { UserRow } from "@/features/users";
import { emitDepositPaid } from "@/features/webhooks";
import { query, transaction } from "@/shared/db";
import { computeFee } from "@/shared/utils/fee";
import { formatSatang } from "@/shared/utils/money";

export interface ReviewItem extends BankEventRow {
  receiver_label: string | null;
  suggestions: UserRow[];
}

function maskDigitsFromRaw(rawText: string): string {
  const marker = rawText.split(" | ผู้โอน: ")[1];
  if (!marker) return "";
  const token = marker.trim().split(/\s+/).pop() ?? "";
  return token.replace(/\D/g, "").slice(-4);
}

export async function listReviewItems(merchantId: number, limit = 50): Promise<ReviewItem[]> {
  const { rows } = await query<BankEventRow & { receiver_label: string | null }>(
    `SELECT e.id, e.kind, e.amount_satang, e.raw_text, e.received_at, e.status, e.note, e.deposit_id, r.label AS receiver_label
     FROM bank_events e LEFT JOIN receiver_accounts r ON r.id = e.receiver_id
     WHERE e.merchant_id = $1 AND e.status = 'unmatched' AND e.kind = 'deposit'
     ORDER BY e.id DESC LIMIT ${limit}`,
    [merchantId],
  );

  const items: ReviewItem[] = [];
  for (const row of rows) {
    const tail = maskDigitsFromRaw(row.raw_text);
    const suggestions =
      tail.length >= 3
        ? (
            await query<UserRow>(
              "SELECT * FROM users WHERE merchant_id = $1 AND right(account_no, $2) = $3 ORDER BY id LIMIT 3",
              [merchantId, tail.length, tail],
            )
          ).rows
        : [];
    items.push({ ...row, suggestions });
  }
  return items;
}

export async function countReviewItems(merchantId: number): Promise<number> {
  const { rows } = await query<{ n: number }>(
    "SELECT count(*)::int AS n FROM bank_events WHERE merchant_id = $1 AND status = 'unmatched' AND kind = 'deposit'",
    [merchantId],
  );
  return rows[0].n;
}

export type ReviewError = "not_found" | "invalid_state" | "customer_not_found" | "customer_blocked";

export function creditEventToCustomer(
  merchantId: number,
  eventId: number,
  userId: number,
  actor: AuditActor,
): Promise<{ ok: true; depositId: number } | { ok: false; error: ReviewError }> {
  return transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, merchantId]);
    const events = await client.query<BankEventRow & { receiver_id: number | null }>(
      "SELECT * FROM bank_events WHERE merchant_id = $1 AND id = $2 FOR UPDATE",
      [merchantId, eventId],
    );
    const event = events.rows[0];
    if (!event) return { ok: false as const, error: "not_found" as const };
    if (event.status !== "unmatched" || event.kind !== "deposit")
      return { ok: false as const, error: "invalid_state" as const };

    const users = await client.query<UserRow>("SELECT * FROM users WHERE id = $1 AND merchant_id = $2 FOR UPDATE", [
      userId,
      merchantId,
    ]);
    const user = users.rows[0];
    if (!user) return { ok: false as const, error: "customer_not_found" as const };
    if (user.blocked_at) return { ok: false as const, error: "customer_blocked" as const };

    const fee = await client.query<{ fee_bps: number; fee_fixed_satang: number }>(
      "SELECT fee_bps, fee_fixed_satang FROM merchants WHERE id = $1",
      [merchantId],
    );
    const now = Date.now();
    const created = await client.query<{ id: number }>(
      `INSERT INTO deposits
         (merchant_id, receiver_id, user_id, base_satang, amount_satang, status, created_at, expires_at, paid_at,
          match_key, platform_fee_satang)
       VALUES ($1, $2, $3, $4, $4, 'paid', $5, $5, $5, $6, $7) RETURNING id`,
      [
        merchantId,
        event.receiver_id,
        userId,
        event.amount_satang,
        now,
        MANUAL_MATCH_KEY,
        computeFee(event.amount_satang, fee.rows[0]?.fee_bps ?? 0, fee.rows[0]?.fee_fixed_satang ?? 0),
      ],
    );
    const depositId = created.rows[0].id;
    // The admin confirmed who this transfer belongs to, so remember how the bank spells that customer's name.
    const learned = aliasToLearn(
      {
        firstName: user.first_name,
        lastName: user.last_name,
        bank: user.bank,
        accountNo: user.account_no,
        senderAlias: user.sender_alias,
      },
      event.sender_name ?? "",
    );
    if (learned) {
      await client.query("UPDATE users SET sender_alias = $1 WHERE id = $2 AND sender_alias IS NULL", [
        learned,
        userId,
      ]);
    }
    await client.query("UPDATE bank_events SET status = 'matched', note = 'manual', deposit_id = $2 WHERE id = $1", [
      eventId,
      depositId,
    ]);
    await client.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
      event.amount_satang,
      userId,
    ]);
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, deposit_id, note, actor, created_at)
       VALUES ($1, $2, $3, 'deposit', $4, 'เติมจากคิวตรวจสอบ', $5, $6)`,
      [merchantId, userId, event.amount_satang, depositId, actor.name, now],
    );
    void recordAudit({
      merchantId,
      actor,
      action: "review.credited",
      summary: `เติมเงินเข้า ฿${formatSatang(event.amount_satang)} ให้ ${user.first_name} ${user.last_name} จากคิวตรวจสอบ (${referenceOf(depositId)})`,
      targetType: "deposit",
      targetId: depositId,
      meta: { eventId },
    });
    void emitDepositPaid(merchantId, depositId).catch(() => undefined);
    return { ok: true as const, depositId };
  });
}

export async function dismissEvent(merchantId: number, eventId: number, actor: AuditActor): Promise<boolean> {
  const result = await query(
    `UPDATE bank_events SET status = 'ignored', note = 'dismissed'
     WHERE merchant_id = $1 AND id = $2 AND status = 'unmatched'`,
    [merchantId, eventId],
  );
  if ((result.rowCount ?? 0) === 0) return false;
  void recordAudit({
    merchantId,
    actor,
    action: "review.dismissed",
    summary: `ปัดทิ้งรายการเงินเข้า #${eventId} ออกจากคิวตรวจสอบ`,
    targetType: "bank_event",
    targetId: eventId,
  });
  return true;
}
