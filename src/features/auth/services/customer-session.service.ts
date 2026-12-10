import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CUSTOMER_COOKIE_NAME, CUSTOMER_SESSION_TTL_MS, ROUTES, shopRoutes } from "@/config/constants";
import { env } from "@/config/env";
import { getMerchant, type MerchantRow } from "@/features/merchants";
import { canUseCustomerPortal } from "./portal-access.service";
import { getUserById, type UserRow } from "@/features/users";
import { safeEqual, signSession } from "@/shared/security/signature";

export async function setCustomerSession(userId: number): Promise<void> {
  const payload = `${userId}.${Date.now() + CUSTOMER_SESSION_TTL_MS}`;
  (await cookies()).set(CUSTOMER_COOKIE_NAME, `${payload}.${signSession(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: CUSTOMER_SESSION_TTL_MS / 1000,
  });
}

export async function clearCustomerSession(): Promise<void> {
  (await cookies()).delete(CUSTOMER_COOKIE_NAME);
}

export async function getCustomerId(): Promise<number | null> {
  const value = (await cookies()).get(CUSTOMER_COOKIE_NAME)?.value;
  await connection();
  if (!value) return null;
  const [id, expiry, signature] = value.split(".");
  if (!id || !expiry || !signature || !/^\d+$/.test(id) || !/^\d+$/.test(expiry)) return null;
  if (Number(expiry) <= Date.now() || !safeEqual(signature, signSession(`${id}.${expiry}`))) return null;
  return Number(id);
}

export interface CustomerContext {
  user: UserRow;
  merchant: MerchantRow;
}

export async function requireCustomer(): Promise<CustomerContext> {
  const id = await getCustomerId();
  const user = id === null ? undefined : await getUserById(id);
  const merchant = user ? await getMerchant(user.merchant_id) : undefined;
  if (!user || !merchant) redirect(ROUTES.home);
  if (merchant.status !== "active" || !(await canUseCustomerPortal(merchant.slug))) {
    redirect(shopRoutes(merchant.slug).login);
  }
  return { user, merchant };
}
