"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { requirePlatformAdmin } from "@/features/auth/services/platform-session.service";
import { assignMerchantAgent, createAgent, setAgentActive, updateMerchantTerms } from "../services/agent.service";
import { setMerchantStatus } from "../../merchants/services/merchant.service";
import { setMerchantApprovalRequired } from "../services/platform-settings.service";
import type { MerchantStatus } from "../../merchants/models/merchant.model";

const STATUSES: MerchantStatus[] = ["active", "suspended", "rejected", "pending"];

export async function setMerchantStatusAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status")) as MerchantStatus;
  if (Number.isInteger(id) && STATUSES.includes(status)) await setMerchantStatus(id, status);
  revalidatePath(ROUTES.platform);
}

export async function setApprovalRequiredAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  await setMerchantApprovalRequired(formData.get("required") === "on");
  revalidatePath(ROUTES.platform);
}

const toSatang = (value: FormDataEntryValue | null) => Math.max(0, Math.round(Number(value ?? 0) * 100)) || 0;

export async function updateMerchantTermsAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const feePercent = Math.min(100, Math.max(0, Number(formData.get("feePercent") ?? 0) || 0));
  const min = toSatang(formData.get("min"));
  const max = Math.max(min, toSatang(formData.get("max")));
  await updateMerchantTerms(id, {
    feeBps: Math.round(feePercent * 100),
    feeFixedSatang: toSatang(formData.get("feeFixed")),
    minDepositSatang: min,
    maxDepositSatang: max,
  });
  const agent = String(formData.get("agentId") ?? "");
  await assignMerchantAgent(id, agent ? Number(agent) : null);
  revalidatePath(ROUTES.platform);
}

export async function createAgentAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const code = String(formData.get("code") ?? "")
    .trim()
    .toLowerCase();
  const percent = Math.min(100, Math.max(0, Number(formData.get("commissionPercent") ?? 0) || 0));
  if (!name || !/^[a-z0-9_-]{2,24}$/.test(code)) return;
  await createAgent({ name, email, code, commissionBps: Math.round(percent * 100) });
  revalidatePath(ROUTES.platform);
}

export async function toggleAgentAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await setAgentActive(id, formData.get("active") === "1");
  revalidatePath(ROUTES.platform);
}
