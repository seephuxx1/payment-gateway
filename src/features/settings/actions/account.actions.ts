"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import {
  updateMerchantName,
  updateMerchantSlipMode,
  updateMerchantWithdrawSettings,
} from "@/features/merchants/services/merchant.service";
import { validateChangePassword, validateShopName } from "@/features/merchants/validators/merchant.validator";
import { changeOwnPassword } from "@/features/team/services/member.service";

export async function updateShopName(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const name = validateShopName(String(formData.get("name") ?? ""));
  if (!name.ok) return { error: name.error };

  await updateMerchantName(access.merchant.id, name.value);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "settings.shop_name",
    summary: `เปลี่ยนชื่อร้านเป็น ${name.value}`,
  });
  revalidatePath(ROUTES.adminSettings);
  return { ok: true };
}

export async function changePassword(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess();
  const input = {
    currentPassword: String(formData.get("currentPassword") ?? ""),
    newPassword: String(formData.get("newPassword") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  };

  const invalid = validateChangePassword(input);
  if (invalid) return { error: invalid };

  const failure = await changeOwnPassword(access.member, input.currentPassword, input.newPassword);
  if (failure) return { error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "auth.password_changed",
    summary: `${access.member.name} เปลี่ยนรหัสผ่านของตัวเอง`,
  });
  return { ok: true };
}

const bahtToSatang = (value: FormDataEntryValue | null) => Math.max(0, Math.round((Number(value ?? 0) || 0) * 100));

const SLIP_MODES_ALLOWED = ["auto", "manual", "off"] as const;

export async function updateSlipMode(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const mode = String(formData.get("mode") ?? "");
  if (!(SLIP_MODES_ALLOWED as readonly string[]).includes(mode)) return { error: "เลือกรูปแบบการออกสลิป" };
  await updateMerchantSlipMode(access.merchant.id, mode as (typeof SLIP_MODES_ALLOWED)[number]);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "settings.slip",
    summary: `ตั้งค่าการออกสลิปเป็น “${mode === "auto" ? "สร้างอัตโนมัติ" : mode === "manual" ? "สร้างเอง" : "ไม่ต้องสร้าง"}”`,
  });
  revalidatePath(ROUTES.adminSettings);
  revalidatePath(ROUTES.adminSlips);
  return { ok: true };
}

export async function updateWithdrawSettings(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const enabled = formData.get("enabled") === "on";
  const feePercent = Number(formData.get("feePercent") ?? 0) || 0;
  const min = bahtToSatang(formData.get("min"));
  const max = bahtToSatang(formData.get("max"));
  if (feePercent < 0 || feePercent > 20) return { error: "ค่าธรรมเนียมต้องอยู่ระหว่าง 0–20%" };
  if (min < 100 || max < min) return { error: "ยอดถอนขั้นต่ำต้องไม่น้อยกว่า 1 บาท และสูงสุดต้องไม่ต่ำกว่าขั้นต่ำ" };

  await updateMerchantWithdrawSettings(access.merchant.id, {
    enabled,
    feeBps: Math.round(feePercent * 100),
    feeFixedSatang: bahtToSatang(formData.get("feeFixed")),
    min,
    max,
  });
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "settings.withdraw",
    summary: `${enabled ? "เปิด" : "ปิด"}การถอนเครดิต (ขั้นต่ำ ฿${min / 100}, สูงสุด ฿${max / 100})`,
  });
  revalidatePath(ROUTES.adminSettings);
  return { ok: true };
}
