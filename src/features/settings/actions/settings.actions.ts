"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import { saveReceiver } from "../services/receiver.service";
import { validateReceiver } from "../validators/receiver.validator";

export async function saveReceiverSettings(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const merchant = await requireMerchant();

  const validation = validateReceiver(formData);
  if (!validation.ok) return { error: validation.error };

  const result = await saveReceiver(merchant.id, validation.value);
  if (!result.ok) return { error: "บัญชีนี้ถูกใช้เป็นบัญชีรับเงินของร้านอื่นแล้ว" };

  revalidatePath(ROUTES.adminSettings);
  return { ok: true };
}
