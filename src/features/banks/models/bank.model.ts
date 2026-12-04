import type { BANKS } from "../constants/banks.constants";

export type BankCode = (typeof BANKS)[number]["code"];

export interface Bank {
  code: BankCode;
  name: string;
}
