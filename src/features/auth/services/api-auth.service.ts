import { env } from "@/config/env";
import { safeEqual, signBody } from "@/shared/security/signature";

export function requireApiKey(request: Request): Response | null {
  const key = env.backendApiKey;
  if (!key) return Response.json({ error: "server_misconfigured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return safeEqual(token, key) ? null : Response.json({ error: "unauthorized" }, { status: 401 });
}

export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = env.bankWebhookSecret;
  if (!secret || !signature) return false;
  return safeEqual(signBody(rawBody, secret), signature);
}
