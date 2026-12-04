"use server";

import type { ActionState } from "@/features/auth/responses/auth.response";
import { requireAdmin } from "@/features/auth/services/admin-session.service";
import { saveReceiver } from "../services/receiver.service";
import { validateReceiver } from "../validators/receiver.validator";

export async function saveReceiverSettings(_previous: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();

  const validation = validateReceiver(formData);
  if (!validation.ok) return { error: validation.error };

  await saveReceiver(validation.value);
  return { ok: true };
}
