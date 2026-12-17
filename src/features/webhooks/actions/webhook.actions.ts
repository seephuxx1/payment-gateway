"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { retryDelivery } from "../services/delivery.service";
import { saveEndpoint, testEndpoint, type EndpointActionResult } from "../services/endpoint-admin.service";
import { deleteEndpoint, rotateEndpointSecret, setEndpointActive } from "../services/endpoint.service";

export type WebhookActionResult = EndpointActionResult;

export async function saveEndpointAction(
  id: number | null,
  urlText: string,
  description: string,
  events: string[],
): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  const result = await saveEndpoint(access.merchant.id, access.actor, id, urlText, description, events);
  if (result.ok) revalidatePath(ROUTES.adminWebhooks);
  return result;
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
  const result = await testEndpoint(access.merchant.id, id);
  revalidatePath(ROUTES.adminWebhooks);
  return result;
}

export async function retryDeliveryPanelAction(id: number): Promise<WebhookActionResult> {
  const access = await requireAccess("webhooks.manage");
  if (!(await retryDelivery(access.merchant.id, id))) return { ok: false, error: "ส่งซ้ำไม่ได้" };
  revalidatePath(ROUTES.adminWebhooks);
  return { ok: true };
}
