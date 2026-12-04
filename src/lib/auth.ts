import { createHmac, timingSafeEqual } from "node:crypto";

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** หน้าบ้าน -> หลังบ้าน: Authorization: Bearer <BACKEND_API_KEY> */
export function requireApiKey(request: Request): Response | null {
  const key = process.env.BACKEND_API_KEY;
  if (!key) return Response.json({ error: "server_misconfigured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return safeEqual(token, key)
    ? null
    : Response.json({ error: "unauthorized" }, { status: 401 });
}

/** มือถือ -> webhook: x-signature = hex(HMAC-SHA256(rawBody, BANK_WEBHOOK_SECRET)) */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.BANK_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}
