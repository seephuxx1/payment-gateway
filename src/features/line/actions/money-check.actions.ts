"use server";

import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getMoneyCheck, type MerchantMoneyCheck } from "../services/money-check.service";

export async function refreshMoneyCheck(): Promise<MerchantMoneyCheck> {
  const access = await requireAccess(undefined, { allowPending: true });
  return getMoneyCheck(access.merchant.id);
}
