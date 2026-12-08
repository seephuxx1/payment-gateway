import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MERCHANT_COOKIE_NAME, MERCHANT_SESSION_TTL_MS, ROUTES } from "@/config/constants";
import { env } from "@/config/env";
import { getMerchant, type MerchantRow } from "@/features/merchants";
import { safeEqual, signSession } from "@/shared/security/signature";

export async function setMerchantSession(merchantId: number): Promise<void> {
  const payload = `${merchantId}.${Date.now() + MERCHANT_SESSION_TTL_MS}`;
  (await cookies()).set(MERCHANT_COOKIE_NAME, `${payload}.${signSession(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: MERCHANT_SESSION_TTL_MS / 1000,
  });
}

export async function clearMerchantSession(): Promise<void> {
  (await cookies()).delete(MERCHANT_COOKIE_NAME);
}

export async function getMerchantSession(): Promise<MerchantRow | null> {
  const value = (await cookies()).get(MERCHANT_COOKIE_NAME)?.value;
  await connection();
  if (!value) return null;
  const [id, expiry, signature] = value.split(".");
  if (!id || !expiry || !signature || !/^\d+$/.test(id) || !/^\d+$/.test(expiry)) return null;
  if (Number(expiry) <= Date.now() || !safeEqual(signature, signSession(`${id}.${expiry}`))) return null;

  const merchant = await getMerchant(Number(id));
  return merchant && merchant.status === "active" ? merchant : null;
}

export async function requireMerchant(): Promise<MerchantRow> {
  const merchant = await getMerchantSession();
  if (!merchant) redirect(ROUTES.adminLogin);
  return merchant;
}
