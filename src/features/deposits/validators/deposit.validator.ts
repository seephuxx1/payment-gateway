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
      error:
        "invalid_external_ref" | "invalid_callback_url" | "invalid_return_url" | "invalid_receiver_id" | "invalid_memo";
    };

export const MAX_MEMO_LENGTH = 60;

/** Optional note printed on the payment slip: text up to 60 characters, no control characters. */
export function readMemo(value: unknown): string | null | "invalid" {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return "invalid";
  const text = value.trim();
  if (text.length === 0) return null;
  return text.length > MAX_MEMO_LENGTH || /[\u0000-\u001f\u007f]/.test(text) ? "invalid" : text;
}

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

  const memo = readMemo(body?.memo);
  if (memo === "invalid") return { ok: false, error: "invalid_memo" };

  return { ok: true, value: { externalRef, callbackUrl, returnUrl, receiverId, memo } };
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
