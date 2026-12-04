import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const COOKIE_NAME = "admin_session";
const TTL_MS = 7 * 24 * 3600 * 1000;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}

export function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function isValid(value: string | undefined): boolean {
  if (!value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  return Number(exp) > Date.now() && safeEqual(sig, sign(exp));
}

/** เทียบรหัสผ่านแบบ constant-time (hash ก่อนให้ความยาวเท่ากัน) */
export function checkAdminPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(input), h(expected));
}

export async function setAdminSession(): Promise<void> {
  const exp = String(Date.now() + TTL_MS);
  (await cookies()).set(COOKIE_NAME, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
}

export async function clearAdminSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

export async function isAdmin(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  // การเช็กหมดอายุอ่านเวลา (Date.now) — ต้องทำตอน request ไม่ใช่ตอน prerender
  await connection();
  return isValid(value);
}

/** ใช้ในทุกหน้า/Server Action ของหลังบ้าน — ไม่ล็อกอินจะ redirect ไปหน้า login */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin/login");
}
