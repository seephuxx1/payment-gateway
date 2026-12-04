import { BANKS } from "../constants/banks.constants";

export function bankName(code: string): string {
  return BANKS.find((bank) => bank.code === code)?.name ?? code;
}

export function isBankCode(code: string): boolean {
  return BANKS.some((bank) => bank.code === code);
}
