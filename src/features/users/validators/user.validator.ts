import { isBankCode } from "@/features/banks";
import type { RegisterUserBody, RegisterUserInput } from "../requests/register-user.request";

export type RegisterUserValidation =
  | { ok: true; value: RegisterUserInput }
  | { ok: false; error: "invalid_first_name" | "invalid_last_name" | "invalid_bank" | "invalid_account_no" };

export function validateRegisterUserBody(body: RegisterUserBody | null): RegisterUserValidation {
  const firstName = typeof body?.firstName === "string" ? body.firstName.trim() : "";
  const lastName = typeof body?.lastName === "string" ? body.lastName.trim() : "";
  const bank = typeof body?.bank === "string" ? body.bank.trim() : "";
  const accountNo = typeof body?.accountNo === "string" ? body.accountNo.replace(/[\s-]/g, "") : "";

  if (!firstName || firstName.length > 60) return { ok: false, error: "invalid_first_name" };
  if (!lastName || lastName.length > 60) return { ok: false, error: "invalid_last_name" };
  if (!isBankCode(bank)) return { ok: false, error: "invalid_bank" };
  if (!/^\d{10,15}$/.test(accountNo)) return { ok: false, error: "invalid_account_no" };

  return { ok: true, value: { firstName, lastName, bank, accountNo } };
}
