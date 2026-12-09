import { MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/config/constants";
import { checkWebhookUrl } from "@/shared/security/safe-url";
import { parseId } from "@/shared/utils/request";
import type { CreateDepositBody, CreateDepositOptions } from "../requests/create-deposit.request";

export type DepositAmountValidation =
  { ok: true; baseSatang: number } | { ok: false; error: "invalid_amount" | "amount_out_of_range" };

export type DepositOptionsValidation =
  | { ok: true; value: CreateDepositOptions }
  | {
      ok: false;
      error: "invalid_external_ref" | "invalid_callback_url" | "invalid_return_url" | "invalid_receiver_id";
    };

export function validateDepositOptions(body: CreateDepositBody | null): DepositOptionsValidation {
  let externalRef: string | null = null;
  if (body?.externalRef !== undefined && body.externalRef !== null) {
    if (typeof body.externalRef !== "string" || !/^[\w.:-]{1,64}$/.test(body.externalRef)) {
      return { ok: false, error: "invalid_external_ref" };
    }
    externalRef = body.externalRef;
  }

  let callbackUrl: string | null = null;
  if (body?.callbackUrl !== undefined && body.callbackUrl !== null) {
    if (typeof body.callbackUrl !== "string" || body.callbackUrl.length > 500) {
      return { ok: false, error: "invalid_callback_url" };
    }
    const checked = checkWebhookUrl(body.callbackUrl);
    if (!checked.ok) return { ok: false, error: "invalid_callback_url" };
    callbackUrl = checked.url;
  }

  let returnUrl: string | null = null;
  if (body?.returnUrl !== undefined && body.returnUrl !== null) {
    if (typeof body.returnUrl !== "string" || body.returnUrl.length > 500) {
      return { ok: false, error: "invalid_return_url" };
    }
    try {
      const url = new URL(body.returnUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "invalid_return_url" };
      returnUrl = url.toString();
    } catch {
      return { ok: false, error: "invalid_return_url" };
    }
  }

  let receiverId: number | null = null;
  if (body?.receiverId !== undefined && body.receiverId !== null) {
    const id = parseId(body.receiverId);
    if (id === null) return { ok: false, error: "invalid_receiver_id" };
    receiverId = id;
  }

  return { ok: true, value: { externalRef, callbackUrl, returnUrl, receiverId } };
}

export function validateDepositAmount(
  amountBaht: unknown,
  limits: { min: number; max: number } = { min: MIN_DEPOSIT_SATANG, max: MAX_DEPOSIT_SATANG },
): DepositAmountValidation {
  if (typeof amountBaht !== "number" || !Number.isSafeInteger(amountBaht))
    return { ok: false, error: "invalid_amount" };
  const baseSatang = amountBaht * 100;
  if (baseSatang < limits.min || baseSatang > limits.max) {
    return { ok: false, error: "amount_out_of_range" };
  }
  return { ok: true, baseSatang };
}
