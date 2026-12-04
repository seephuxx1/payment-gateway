import { formatSatang } from "@/shared/utils/money";
import type { UserRow } from "../models/user.model";

export interface UserBalanceResponse {
  id: number;
  firstName: string;
  lastName: string;
  bank: string;
  balance: string;
}

export interface CreatedUserResponse extends UserBalanceResponse {
  accountNo: string;
}

export function toUserBalanceResponse(user: UserRow): UserBalanceResponse {
  return {
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    bank: user.bank,
    balance: formatSatang(user.balance_satang),
  };
}

export function toCreatedUserResponse(user: UserRow): CreatedUserResponse {
  return { ...toUserBalanceResponse(user), accountNo: user.account_no };
}
