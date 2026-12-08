import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ADMIN_COOKIE_NAME, ADMIN_SESSION_TTL_MS, ROUTES } from "@/config/constants";
import { env } from "@/config/env";
import { safeEqual, signSession } from "@/shared/security/signature";

function isValidToken(value: string | undefined): boolean {
  if (!value) return false;
  const [expiry, signature] = value.split(".");
  if (!expiry || !signature || !/^\d+$/.test(expiry)) return false;
  return Number(expiry) > Date.now() && safeEqual(signature, signSession(expiry));
}

export function checkAdminPassword(input: string): boolean {
  const expected = env.adminPassword;
  if (!expected) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(input), digest(expected));
}

export async function setAdminSession(): Promise<void> {
  const expiry = String(Date.now() + ADMIN_SESSION_TTL_MS);
  (await cookies()).set(ADMIN_COOKIE_NAME, `${expiry}.${signSession(expiry)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: "/",
    maxAge: ADMIN_SESSION_TTL_MS / 1000,
  });
}

export async function clearAdminSession(): Promise<void> {
  (await cookies()).delete(ADMIN_COOKIE_NAME);
}

export async function isPlatformAdmin(): Promise<boolean> {
  const value = (await cookies()).get(ADMIN_COOKIE_NAME)?.value;
  await connection();
  return isValidToken(value);
}

export async function requirePlatformAdmin(): Promise<void> {
  if (!(await isPlatformAdmin())) redirect(ROUTES.platformLogin);
}
