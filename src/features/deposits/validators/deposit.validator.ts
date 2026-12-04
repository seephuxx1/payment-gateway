import { MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/config/constants";
import type { CreateDepositBody, CreateDepositOptions } from "../requests/create-deposit.request";

export type DepositAmountValidation =
  { ok: true; baseSatang: number } | { ok: false; error: "invalid_amount" | "amount_out_of_range" };

export type DepositOptionsValidation =
  { ok: true; value: CreateDepositOptions } | { ok: false; error: "invalid_external_ref" | "invalid_callback_url" };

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
    try {
      const url = new URL(body.callbackUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "invalid_callback_url" };
      callbackUrl = url.toString();
    } catch {
      return { ok: false, error: "invalid_callback_url" };
    }
  }

  return { ok: true, value: { externalRef, callbackUrl } };
}

export function validateDepositAmount(amountBaht: number): DepositAmountValidation {
  if (!Number.isInteger(amountBaht)) return { ok: false, error: "invalid_amount" };
  const baseSatang = amountBaht * 100;
  if (baseSatang < MIN_DEPOSIT_SATANG || baseSatang > MAX_DEPOSIT_SATANG) {
    return { ok: false, error: "amount_out_of_range" };
  }
  return { ok: true, baseSatang };
}
