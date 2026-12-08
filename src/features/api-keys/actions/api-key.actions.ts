"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { rotateWebhookSecret } from "@/features/merchants/services/merchant.service";
import { API_KEY_SCOPES } from "../constants/api-scopes";
import type { KeyActionState } from "../responses/api-key.response";
import { createApiKey, revokeApiKey } from "../services/api-key.service";

const MAX_LABEL_LENGTH = 40;

export async function createApiKeyAction(_previous: KeyActionState, formData: FormData): Promise<KeyActionState> {
  const access = await requireAccess("developers.manage");
  const label = String(formData.get("label") ?? "").trim() || "ไม่ระบุชื่อ";
  if (label.length > MAX_LABEL_LENGTH) return { error: "ชื่อ key ยาวเกินไป (ไม่เกิน 40 ตัวอักษร)" };

  const allowed = API_KEY_SCOPES.map((scope) => scope.key as string);
  const scopes = formData
    .getAll("scope")
    .map(String)
    .filter((scope) => allowed.includes(scope));
  if (scopes.length === 0) return { error: "เลือกสิทธิ์ของ key อย่างน้อย 1 รายการ" };

  const result = await createApiKey(access.merchant.id, label, scopes);
  if (!result.ok) return { error: "สร้าง key ได้สูงสุด 10 อัน ยกเลิกอันที่ไม่ใช้ก่อน" };

  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "api_key.created",
    summary: `สร้าง API key "${label}" (${scopes.length} สิทธิ์)`,
    targetType: "api_key",
    targetId: result.row.id,
  });
  revalidatePath(ROUTES.adminApiKeys);
  return { ok: true, key: result.key };
}

export async function revokeApiKeyAction(formData: FormData): Promise<void> {
  const access = await requireAccess("developers.manage");
  const id = Number(formData.get("id"));
  if (Number.isInteger(id) && (await revokeApiKey(access.merchant.id, id))) {
    await recordAudit({
      merchantId: access.merchant.id,
      actor: access.actor,
      action: "api_key.revoked",
      summary: `ยกเลิก API key #${id}`,
      targetType: "api_key",
      targetId: id,
    });
  }
  revalidatePath(ROUTES.adminApiKeys);
}

export async function rotateWebhookSecretAction(): Promise<void> {
  const access = await requireAccess("developers.manage");
  await rotateWebhookSecret(access.merchant.id);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "webhook.secret_rotated",
    summary: "สร้าง Webhook secret ใหม่",
  });
  revalidatePath(ROUTES.adminApiKeys);
}
