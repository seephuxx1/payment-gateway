import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { safeEqual, sign } from "./session";

const COOKIE_NAME = "customer_session";
const TTL_MS = 30 * 24 * 3600 * 1000;

/** cookie = "<userId>.<expiresMs>.<hmac>" */
export async function setCustomerSession(userId: number): Promise<void> {
  const payload = `${userId}.${Date.now() + TTL_MS}`;
  (await cookies()).set(COOKIE_NAME, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
}

export async function clearCustomerSession(): Promise<void> {
  (await cookies()).delete(COOKIE_NAME);
}

/** คืน userId ของลูกค้าที่ล็อกอินอยู่ หรือ null */
export async function getCustomerId(): Promise<number | null> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  // เช็กหมดอายุอ่านเวลา — ต้องทำตอน request ไม่ใช่ตอน prerender
  await connection();
  if (!value) return null;
  const [id, exp, sig] = value.split(".");
  if (!id || !exp || !sig || !/^\d+$/.test(id) || !/^\d+$/.test(exp)) return null;
  if (Number(exp) <= Date.now() || !safeEqual(sig, sign(`${id}.${exp}`))) return null;
  return Number(id);
}

/** ใช้ในทุกหน้า/Server Action ของลูกค้า — ยังไม่สมัคร/หมดอายุจะ redirect ไปหน้า login */
export async function requireCustomerId(): Promise<number> {
  const id = await getCustomerId();
  if (id === null) redirect("/login");
  return id;
}
