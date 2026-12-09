"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { checkWebhookUrl } from "@/shared/security/safe-url";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { query } from "@/shared/db";
import { randomToken } from "@/shared/security/crypto";
import { ALL_WEBHOOK_EVENTS } from "../constants/events";
import type { DeliveryRow } from "../models/webhook.model";
import { retryDelivery } from "../services/delivery.service";
import { deliverNow } from "../services/dispatcher.service";
import {
  createEndpoint,
  deleteEndpoint,
  getEndpoint,
  rotateEndpointSecret,
  setEndpointActive,
  updateEndpoint,
} from "../services/endpoint.service";

export type WebhookActionResult = { ok: true; message?: string } | { ok: false; error: string };

function validateUrl(value: string): string | null {
  const checked = checkWebhookUrl(value);
  return checked.ok ? checked.url : null;
}

export async function saveEndpointAction(
  id: number | null,
  urlText: string,
  description: string,
  events: string[],
): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  const url = validateUrl(urlText.trim());
  if (!url)
    return {
      ok: false,
      error: "URL ต้องขึ้นต้นด้วย http:// หรือ https:// เป็นที่อยู่สาธารณะ (ไม่ใช่ localhost/เครือข่ายภายใน) และไม่ฝังรหัสผ่านใน URL",
    };
  const chosen = events.filter((event) => ALL_WEBHOOK_EVENTS.includes(event));
  if (chosen.length === 0) return { ok: false, error: "เลือกเหตุการณ์อย่างน้อย 1 รายการ" };
  const input = { url, description: description.trim().slice(0, 80) || null, events: chosen };

  if (id === null) {
    const created = await createEndpoint(access.merchant.id, input);
    await recordAudit({
      merchantId: access.merchant.id,
      actor: access.actor,
      action: "webhook.endpoint_created",
      summary: `เพิ่ม webhook endpoint ${url}`,
      targetType: "webhook_endpoint",
      targetId: created.id,
    });
  } else {
    if (!(await updateEndpoint(access.merchant.id, id, input))) return { ok: false, error: "ไม่พบ endpoint" };
    await recordAudit({
      merchantId: access.merchant.id,
      actor: access.actor,
      action: "webhook.endpoint_updated",
      summary: `แก้ webhook endpoint #${id}`,
      targetType: "webhook_endpoint",
      targetId: id,
    });
  }
  revalidatePath(ROUTES.adminWebhooks);
  return { ok: true };
}

export async function toggleEndpointAction(id: number, active: boolean): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  if (!(await setEndpointActive(access.merchant.id, id, active))) return { ok: false, error: "ไม่พบ endpoint" };
  revalidatePath(ROUTES.adminWebhooks);
  return { ok: true };
}

export async function rotateEndpointSecretAction(id: number): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  if (!(await rotateEndpointSecret(access.merchant.id, id))) return { ok: false, error: "ไม่พบ endpoint" };
  revalidatePath(ROUTES.adminWebhooks);
  return { ok: true };
}

export async function deleteEndpointAction(id: number): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  if (!(await deleteEndpoint(access.merchant.id, id))) return { ok: false, error: "ไม่พบ endpoint" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "webhook.endpoint_deleted",
    summary: `ลบ webhook endpoint #${id}`,
    targetType: "webhook_endpoint",
    targetId: id,
  });
  revalidatePath(ROUTES.adminWebhooks);
  return { ok: true };
}

export async function testEndpointAction(id: number): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  const endpoint = await getEndpoint(access.merchant.id, id);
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
    [access.merchant.id, endpoint.id, endpoint.url, endpoint.secret, payload, Date.now()],
  );
  const outcome = await deliverNow(rows[0]);
  revalidatePath(ROUTES.adminWebhooks);
  return outcome.ok
    ? { ok: true, message: `ส่งสำเร็จ (HTTP ${outcome.status})` }
    : { ok: false, error: outcome.error ? `ส่งไม่สำเร็จ: ${outcome.error}` : `เว็บคุณตอบ HTTP ${outcome.status}` };
}

export async function retryDeliveryPanelAction(id: number): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  if (!(await retryDelivery(access.merchant.id, id))) return { ok: false, error: "ส่งซ้ำไม่ได้" };
  revalidatePath(ROUTES.adminWebhooks);
  return { ok: true };
}
