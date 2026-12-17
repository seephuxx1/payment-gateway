"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { recordAudit } from "@/features/audit";
import { createApiKey, revokeApiKey, updateApiKeyIps } from "@/features/api-keys/services/api-key.service";
import { rotateWebhookSecret } from "@/features/merchants/services/merchant.service";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { createDeposit } from "@/features/deposits";
import { registerUser } from "@/features/users";
import { WEBHOOK_EVENTS, type WebhookEventName } from "@/features/webhooks/constants/events";
import { retryDelivery } from "@/features/webhooks/services/delivery.service";
import { saveEndpoint, testEndpoint } from "@/features/webhooks/services/endpoint-admin.service";
import { deleteEndpoint, rotateEndpointSecret, setEndpointActive } from "@/features/webhooks/services/endpoint.service";
import {
  approveWithdrawal,
  markWithdrawalPaid,
  rejectWithdrawal,
} from "@/features/withdrawals/services/withdrawal.service";
import { parseIpRules } from "@/shared/security/client-ip";
import { randomToken } from "@/shared/security/crypto";
import { API_KEY_SCOPES } from "@/features/api-keys/constants/api-scopes";
import type { KeyActionState } from "@/features/api-keys/responses/api-key.response";
import {
  creditTestUser,
  ensureSandbox,
  getSandbox,
  resetSandbox,
  SANDBOX_ACTOR,
  simulateDepositPaid,
  type SandboxError,
} from "../services/sandbox.service";
import { sendSampleEvent } from "../services/sample-events";

export type SandboxResult = { ok: true; message?: string } | { ok: false; error: string };

const ERROR_TEXT: Record<SandboxError, string> = {
  not_found: "ไม่พบรายการ",
  not_pending: "รายการนี้ไม่ได้รอชำระ (ชำระแล้ว หมดอายุ หรือยกเลิก)",
  no_receiver: "ไม่พบบัญชีรับเงินทดสอบ",
  invalid_amount: "จำนวนเงินไม่ถูกต้อง",
  invalid_state: "สถานะไม่อนุญาตให้ทำรายการนี้",
  insufficient_balance: "เครดิตไม่พอ",
};

async function context() {
  const access = await requireAccess("developers.manage");
  const sandbox = await getSandbox(access.merchant.id);
  return { access, sandbox };
}

async function need() {
  const { access, sandbox } = await context();
  if (!sandbox) throw new Error("sandbox not enabled");
  return { access, sandbox };
}

const done = () => revalidatePath(ROUTES.adminSandbox);

export async function enableSandboxAction(): Promise<SandboxResult> {
  const access = await requireAccess("developers.manage");
  await ensureSandbox(access.merchant);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "sandbox.enabled",
    summary: "เปิดใช้งานโหมดทดสอบ (sandbox)",
  });
  done();
  return { ok: true };
}

export async function createTestKeyAction(_previous: KeyActionState, formData: FormData): Promise<KeyActionState> {
  const { access, sandbox } = await need();
  const label = String(formData.get("label") ?? "").trim() || "test key";
  if (label.length > 40) return { error: "ชื่อ key ยาวเกินไป (ไม่เกิน 40 ตัวอักษร)" };
  const allowed = API_KEY_SCOPES.map((scope) => scope.key as string);
  const scopes = formData
    .getAll("scope")
    .map(String)
    .filter((scope) => allowed.includes(scope));
  if (scopes.length === 0) return { error: "เลือกสิทธิ์ของ key อย่างน้อย 1 รายการ" };
  const parsed = parseIpRules(String(formData.get("ips") ?? ""));
  if (!parsed.ok) return { error: parsed.error };
  const result = await createApiKey(sandbox.id, label, scopes, true, parsed.rules);
  if (!result.ok) return { error: "สร้าง test key ได้สูงสุด 10 อัน ยกเลิกอันที่ไม่ใช้ก่อน" };
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "sandbox.key_created",
    summary: `สร้าง test API key "${label}"`,
  });
  done();
  return { ok: true, key: result.key };
}

export async function revokeTestKeyAction(formData: FormData): Promise<void> {
  const { sandbox } = await need();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await revokeApiKey(sandbox.id, id);
  done();
}

export async function updateTestKeyIpsAction(keyId: number, text: string): Promise<{ ok: boolean; error?: string }> {
  const { sandbox } = await need();
  const parsed = parseIpRules(text);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  if (!(await updateApiKeyIps(sandbox.id, keyId, parsed.rules))) return { ok: false, error: "ไม่พบ key นี้" };
  done();
  return { ok: true };
}

export async function saveSandboxEndpointAction(
  id: number | null,
  url: string,
  description: string,
  events: string[],
): Promise<SandboxResult> {
  const { access, sandbox } = await need();
  const result = await saveEndpoint(sandbox.id, access.actor, id, url, description, events);
  if (result.ok) done();
  return result;
}

export async function toggleSandboxEndpointAction(id: number, active: boolean): Promise<SandboxResult> {
  const { sandbox } = await need();
  if (!(await setEndpointActive(sandbox.id, id, active))) return { ok: false, error: "ไม่พบ endpoint" };
  done();
  return { ok: true };
}

export async function rotateSandboxEndpointSecretAction(id: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  if (!(await rotateEndpointSecret(sandbox.id, id))) return { ok: false, error: "ไม่พบ endpoint" };
  done();
  return { ok: true };
}

export async function deleteSandboxEndpointAction(id: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  if (!(await deleteEndpoint(sandbox.id, id))) return { ok: false, error: "ไม่พบ endpoint" };
  done();
  return { ok: true };
}

export async function testSandboxEndpointAction(id: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  const result = await testEndpoint(sandbox.id, id);
  done();
  return result;
}

export async function retrySandboxDeliveryAction(id: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  if (!(await retryDelivery(sandbox.id, id))) return { ok: false, error: "ส่งซ้ำไม่ได้" };
  done();
  return { ok: true };
}

export async function sendSampleEventAction(endpointId: number, event: string): Promise<SandboxResult> {
  const { sandbox } = await need();
  if (!WEBHOOK_EVENTS.some((item) => item.key === event)) return { ok: false, error: "ไม่รู้จักเหตุการณ์นี้" };
  const result = await sendSampleEvent(sandbox.id, endpointId, event as WebhookEventName);
  done();
  return result.ok ? { ok: true, message: `ส่งตัวอย่างสำเร็จ (HTTP ${result.status})` } : result;
}

const FIRST = ["สมชาย", "สมหญิง", "วิชัย", "มาลี", "ประเสริฐ", "ศิริพร"];
const LAST = ["ใจดี", "รักไทย", "สุขสันต์", "มั่นคง", "เจริญ"];
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export async function createTestUserAction(): Promise<SandboxResult> {
  const { sandbox } = await need();
  const accountNo = `${Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)}`;
  const created = await registerUser(sandbox.id, {
    firstName: pick(FIRST),
    lastName: pick(LAST),
    bank: "KTB",
    accountNo,
  });
  if (!created.ok) return { ok: false, error: "สร้างผู้ใช้ไม่สำเร็จ ลองอีกครั้ง" };
  done();
  return { ok: true, message: `สร้างผู้ใช้ทดสอบ #${created.user.id}` };
}

export async function createTestDepositAction(userId: number, baht: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  if (!Number.isInteger(baht) || baht < 10 || baht > 50_000)
    return { ok: false, error: "ยอดฝากต้องเป็นบาทเต็ม 10 ถึง 50,000" };
  const result = await createDeposit(sandbox.id, userId, baht * 100, {
    externalRef: `TEST-${randomToken(4)}`,
    callbackUrl: null,
  });
  if (!result.ok) return { ok: false, error: "สร้างรายการฝากไม่สำเร็จ" };
  done();
  return { ok: true, message: `สร้างรายการฝากทดสอบ #${result.deposit.id}` };
}

export async function simulatePaidAction(depositId: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  const result = await simulateDepositPaid(sandbox, depositId);
  done();
  return result.ok ? { ok: true, message: "จำลองเงินเข้าแล้ว" } : { ok: false, error: ERROR_TEXT[result.error] };
}

export async function creditTestUserAction(userId: number, baht: number): Promise<SandboxResult> {
  const { sandbox } = await need();
  const result = await creditTestUser(sandbox, userId, Math.round(baht * 100));
  done();
  return result.ok ? { ok: true, message: "เติมเครดิตทดสอบแล้ว" } : { ok: false, error: ERROR_TEXT[result.error] };
}

export async function sandboxWithdrawalAction(
  id: number,
  action: "approve" | "pay" | "reject",
): Promise<SandboxResult> {
  const { sandbox } = await need();
  const result =
    action === "approve"
      ? await approveWithdrawal(sandbox.id, id, SANDBOX_ACTOR)
      : action === "pay"
        ? await markWithdrawalPaid(sandbox.id, id, SANDBOX_ACTOR, "sandbox")
        : await rejectWithdrawal(sandbox.id, id, "ปฏิเสธในโหมดทดสอบ", SANDBOX_ACTOR);
  done();
  return result.ok ? { ok: true } : { ok: false, error: "สถานะรายการไม่รองรับการทำรายการนี้" };
}

export async function rotateSandboxSecretAction(): Promise<void> {
  const { sandbox } = await need();
  await rotateWebhookSecret(sandbox.id);
  done();
}

export async function resetSandboxAction(): Promise<SandboxResult> {
  const { access, sandbox } = await need();
  await resetSandbox(sandbox);
  await recordAudit({
    merchantId: access.merchant.id,
    actor: access.actor,
    action: "sandbox.reset",
    summary: "ล้างข้อมูลทดสอบ (sandbox)",
  });
  done();
  return { ok: true, message: "ล้างข้อมูลทดสอบแล้ว" };
}
