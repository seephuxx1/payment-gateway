import { MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/config/constants";

export type DepositAmountValidation =
  { ok: true; baseSatang: number } | { ok: false; error: "invalid_amount" | "amount_out_of_range" };

export function validateDepositAmount(amountBaht: number): DepositAmountValidation {
  if (!Number.isInteger(amountBaht)) return { ok: false, error: "invalid_amount" };
  const baseSatang = amountBaht * 100;
  if (baseSatang < MIN_DEPOSIT_SATANG || baseSatang > MAX_DEPOSIT_SATANG) {
    return { ok: false, error: "amount_out_of_range" };
  }
  return { ok: true, baseSatang };
}
