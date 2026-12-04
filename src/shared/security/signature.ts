import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/config/env";

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function signSession(payload: string): string {
  return createHmac("sha256", env.sessionSecret).update(payload).digest("hex");
}

export function signBody(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}
