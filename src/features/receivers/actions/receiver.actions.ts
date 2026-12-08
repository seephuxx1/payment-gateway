"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import {
  createReceiver,
  deleteReceiver,
  setPrimaryReceiver,
  setReceiverActive,
  updateReceiver,
  type ReceiverError,
} from "../services/receiver.service";
import { validateReceiver } from "../validators/receiver.validator";

const MESSAGES: Record<ReceiverError, string> = {
  account_in_use: "บัญชีนี้ถูกใช้เป็นบัญชีรับเงินแล้ว (ของร้านนี้หรือร้านอื่น)",
  not_found: "ไม่พบบัญชีนี้",
  in_use: "บัญชีนี้มีรายการฝากอยู่แล้ว ลบไม่ได้ ให้ปิดใช้งานแทน",
  last_active: "ต้องมีบัญชีที่เปิดใช้งานอย่างน้อย 1 บัญชี",
};

export async function saveReceiverAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const validation = validateReceiver(formData);
  if (!validation.ok) return { error: validation.error };

  const id = Number(formData.get("id"));
  const editing = Number.isInteger(id) && id > 0;
  let targetId = id;
  if (editing) {
    const result = await updateReceiver(access.merchant.id, id, validation.value);
    if (!result.ok) return { error: MESSAGES[result.error] };
  } else {
    const result = await createReceiver(access.merchant.id, validation.value);
    if (!result.ok) return { error: MESSAGES[result.error] };
    targetId = result.receiver.id;
  }

  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: editing ? "receiver.updated" : "receiver.created",
    summary: `${editing ? "แก้ไข" : "เพิ่ม"}บัญชีรับเงิน ${validation.value.label} (${validation.value.bank} ${validation.value.accountNo})`,
    targetType: "receiver",
    targetId,
  });
  revalidatePath(ROUTES.adminAccounts);
  return { ok: true };
}

export async function setPrimaryReceiverAction(id: number): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  if (!(await setPrimaryReceiver(access.merchant.id, id))) return { error: MESSAGES.not_found };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "receiver.primary",
    summary: `ตั้งบัญชี #${id} เป็นบัญชีหลัก`,
    targetType: "receiver",
    targetId: id,
  });
  revalidatePath(ROUTES.adminAccounts);
  return { ok: true };
}

export async function toggleReceiverAction(id: number, active: boolean): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const result = await setReceiverActive(access.merchant.id, id, active);
  if (!result.ok) return { error: MESSAGES[result.error] };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: active ? "receiver.enabled" : "receiver.disabled",
    summary: `${active ? "เปิด" : "ปิด"}ใช้งานบัญชีรับเงิน #${id}`,
    targetType: "receiver",
    targetId: id,
  });
  revalidatePath(ROUTES.adminAccounts);
  return { ok: true };
}

export async function deleteReceiverAction(id: number): Promise<ActionState> {
  const access = await requireAccess("settings.manage");
  const result = await deleteReceiver(access.merchant.id, id);
  if (!result.ok) return { error: MESSAGES[result.error] };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "receiver.deleted",
    summary: `ลบบัญชีรับเงิน #${id}`,
    targetType: "receiver",
    targetId: id,
  });
  revalidatePath(ROUTES.adminAccounts);
  return { ok: true };
}
