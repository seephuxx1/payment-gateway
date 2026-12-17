import { recordAudit, type AuditActor } from "@/features/audit";
import { query } from "@/shared/db";
import { randomToken } from "@/shared/security/crypto";
import { checkWebhookUrl } from "@/shared/security/safe-url";
import { ALL_WEBHOOK_EVENTS } from "../constants/events";
import type { DeliveryRow } from "../models/webhook.model";
import { deliverNow } from "./dispatcher.service";
import { createEndpoint, getEndpoint, updateEndpoint } from "./endpoint.service";

export type EndpointActionResult = { ok: true; message?: string } | { ok: false; error: string };

export async function saveEndpoint(
  merchantId: number,
  actor: AuditActor,
  id: number | null,
  urlText: string,
  description: string,
  events: string[],
): Promise<EndpointActionResult> {
  const checked = checkWebhookUrl(urlText.trim());
  if (!checked.ok) {
    return {
      ok: false,
      error: "URL ต้องขึ้นต้นด้วย http:// หรือ https:// เป็นที่อยู่สาธารณะ (ไม่ใช่ localhost/เครือข่ายภายใน) และไม่ฝังรหัสผ่านใน URL",
    };
  }
  const chosen = events.filter((event) => ALL_WEBHOOK_EVENTS.includes(event));
  if (chosen.length === 0) return { ok: false, error: "เลือกเหตุการณ์อย่างน้อย 1 รายการ" };
  const input = { url: checked.url, description: description.trim().slice(0, 80) || null, events: chosen };

  if (id === null) {
    const created = await createEndpoint(merchantId, input);
    await recordAudit({
      merchantId,
      actor,
      action: "webhook.endpoint_created",
      summary: `เพิ่ม webhook endpoint ${checked.url}`,
      targetType: "webhook_endpoint",
      targetId: created.id,
    });
  } else {
    if (!(await updateEndpoint(merchantId, id, input))) return { ok: false, error: "ไม่พบ endpoint" };
    await recordAudit({
      merchantId,
      actor,
      action: "webhook.endpoint_updated",
      summary: `แก้ webhook endpoint #${id}`,
      targetType: "webhook_endpoint",
      targetId: id,
    });
  }
  return { ok: true };
}

export async function testEndpoint(merchantId: number, id: number): Promise<EndpointActionResult> {
  const endpoint = await getEndpoint(merchantId, id);
  if (!endpoint) return { ok: false, error: "ไม่พบ endpoint" };

  const payload = JSON.stringify({
    id: `evt_${randomToken(12)}`,
    event: "webhook.test",
    createdAt: new Date().toISOString(),
    data: { message: "ทดสอบการเชื่อมต่อ webhook" },
  });
  const { rows } = await query<DeliveryRow>(
    `INSERT INTO webhook_deliveries (merchant_id, endpoint_id, url, secret, event, payload, state, next_at, created_at)
     VALUES ($1, $2, $3, $4, 'webhook.test', $5, 'pending', $6, $6) RETURNING *`,
    [merchantId, endpoint.id, endpoint.url, endpoint.secret, payload, Date.now()],
  );
  const outcome = await deliverNow(rows[0]);
  return outcome.ok
    ? { ok: true, message: `ส่งสำเร็จ (HTTP ${outcome.status})` }
    : { ok: false, error: outcome.error ? `ส่งไม่สำเร็จ: ${outcome.error}` : `เว็บคุณตอบ HTTP ${outcome.status}` };
}
