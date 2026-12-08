"use server";

import { redirect } from "next/navigation";
import { ROUTES } from "@/config/constants";
import type { ActionState } from "../responses/auth.response";
import { checkAdminPassword, clearAdminSession, setAdminSession } from "../services/platform-session.service";

const FAILED_LOGIN_DELAY_MS = 600;

export async function platformLogin(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const password = String(formData.get("password") ?? "");
  if (!checkAdminPassword(password)) {
    await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
    return { error: "รหัสผ่านไม่ถูกต้อง" };
  }
  await setAdminSession();
  redirect(ROUTES.platform);
}

export async function platformLogout(): Promise<void> {
  await clearAdminSession();
  redirect(ROUTES.platformLogin);
}
