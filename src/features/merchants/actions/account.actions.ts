"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import type { KeyActionState } from "../responses/merchant.response";
import { createApiKey, revokeApiKey } from "../services/api-key.service";
import { changeMerchantPassword, rotateWebhookSecret, updateMerchantName } from "../services/merchant.service";
import { validateChangePassword, validateShopName } from "../validators/merchant.validator";

const MAX_LABEL_LENGTH = 40;

export async function updateShopName(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const merchant = await requireMerchant();
  const name = validateShopName(String(formData.get("name") ?? ""));
  if (!name.ok) return { error: name.error };

  await updateMerchantName(merchant.id, name.value);
  revalidatePath(ROUTES.adminSettings);
  return { ok: true };
}

export async function changePassword(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const merchant = await requireMerchant();
  const input = {
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  };

  const invalid = validateChangePassword(input);
  if (invalid) return { error: invalid };

  const failure = await changeMerchantPassword(merchant, input.currentPassword, input.newPassword);
  if (failure) return { error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" };
  return { ok: true };
}

export async function createApiKeyAction(_previous: KeyActionState, formData: FormData): Promise<KeyActionState> {
  const merchant = await requireMerchant();
  const label = String(formData.get("label") ?? "").trim() || "ไม่ระบุชื่อ";
  if (label.length > MAX_LABEL_LENGTH) return { error: "ชื่อ key ยาวเกินไป (ไม่เกิน 40 ตัวอักษร)" };

  const result = await createApiKey(merchant.id, label);
  if (!result.ok) return { error: "สร้าง key ได้สูงสุด 10 อัน ยกเลิกอันที่ไม่ใช้ก่อน" };

  revalidatePath(ROUTES.adminApiKeys);
  return { ok: true, key: result.key };
}

export async function revokeApiKeyAction(formData: FormData): Promise<void> {
  const merchant = await requireMerchant();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await revokeApiKey(merchant.id, id);
  revalidatePath(ROUTES.adminApiKeys);
}

export async function rotateWebhookSecretAction(): Promise<void> {
  const merchant = await requireMerchant();
  await rotateWebhookSecret(merchant.id);
  revalidatePath(ROUTES.adminApiKeys);
}
