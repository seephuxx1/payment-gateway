"use server";

import { revalidatePath } from "next/cache";
import { ROUTES } from "@/config/constants";
import { requirePlatformAdmin } from "@/features/auth/services/platform-session.service";
import { setMerchantStatus } from "../services/merchant.service";

export async function setMerchantStatusAction(formData: FormData): Promise<void> {
  await requirePlatformAdmin();
  const id = Number(formData.get("id"));
  const status = formData.get("status") === "suspended" ? "suspended" : "active";
  if (Number.isInteger(id)) await setMerchantStatus(id, status);
  revalidatePath(ROUTES.platform);
}
