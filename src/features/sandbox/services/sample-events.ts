import { randomToken } from "@/shared/security/crypto";
import { query } from "@/shared/db";
import { deliverNow } from "@/features/webhooks/services/dispatcher.service";
import { getEndpoint } from "@/features/webhooks/services/endpoint.service";
import type { DeliveryRow } from "@/features/webhooks/models/webhook.model";
import type { WebhookEventName } from "@/features/webhooks/constants/events";

/** Example data for each event, shaped like the real thing, so a developer can test a handler without any activity. */
export function sampleEventData(event: WebhookEventName): Record<string, unknown> {
  const now = new Date().toISOString();
  switch (event) {
    case "deposit.paid":
      return {
        depositId: 12,
        userId: 3,
        externalRef: "ORDER-1001",
        amount: "100.37",
        receiverId: 1,
        status: "paid",
        paidAt: now,
      };
    case "deposit.cancelled":
      return { depositId: 13, userId: 3, externalRef: "ORDER-1002", amount: "250.00" };
    case "withdrawal.requested":
      return {
        withdrawalId: 5,
        userId: 3,
        externalRef: "WD-77",
        amount: "500.00",
        fee: "5.00",
        netAmount: "495.00",
        status: "pending",
        destination: { bank: "KTB", accountNo: "1112223334" },
      };
    case "withdrawal.paid":
      return {
        withdrawalId: 5,
        userId: 3,
        externalRef: "WD-77",
        amount: "500.00",
        fee: "5.00",
        netAmount: "495.00",
        status: "paid",
        destination: { bank: "KTB", accountNo: "1112223334" },
        via: "manual",
      };
    case "withdrawal.rejected":
      return {
        withdrawalId: 6,
        userId: 3,
        externalRef: "WD-78",
        amount: "300.00",
        fee: "5.00",
        netAmount: "295.00",
        status: "rejected",
        destination: { bank: "KTB", accountNo: "1112223334" },
        reason: "ข้อมูลบัญชีไม่ตรง",
      };
    case "customer.created":
      return { userId: 3, firstName: "สมชาย", lastName: "ใจดี", bank: "KTB" };
    case "balance.adjusted":
      return { userId: 3, delta: "100.00", balance: "600.00", reason: "โบนัส" };
    default:
      return { message: "ทดสอบการเชื่อมต่อ webhook" };
  }
}

/** Sends one example event to one of the sandbox's endpoints right now and reports how the receiver answered. */
export async function sendSampleEvent(
  sandboxId: number,
  endpointId: number,
  event: WebhookEventName,
): Promise<{ ok: true; status: number } | { ok: false; error: string }> {
  const endpoint = await getEndpoint(sandboxId, endpointId);
  if (!endpoint) return { ok: false, error: "ไม่พบ endpoint" };
  const payload = JSON.stringify({
    id: `evt_${randomToken(12)}`,
    event,
    livemode: false,
    createdAt: new Date().toISOString(),
    data: sampleEventData(event),
  });
  const { rows } = await query<DeliveryRow>(
    `INSERT INTO webhook_deliveries (merchant_id, endpoint_id, url, secret, event, payload, state, next_at, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $7) RETURNING *`,
    [sandboxId, endpoint.id, endpoint.url, endpoint.secret, event, payload, Date.now()],
  );
  const outcome = await deliverNow(rows[0]);
  return outcome.ok
    ? { ok: true, status: outcome.status ?? 200 }
    : { ok: false, error: outcome.error ? `ส่งไม่สำเร็จ: ${outcome.error}` : `เว็บคุณตอบ HTTP ${outcome.status}` };
}
