import { authenticateApiKey, type MerchantRow } from "@/features/merchants";
import { safeEqual, signBody } from "@/shared/security/signature";

export type ApiAuthResult = { ok: true; merchant: MerchantRow } | { ok: false; response: Response };

export async function authenticateRequest(request: Request): Promise<ApiAuthResult> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const merchant = token ? await authenticateApiKey(token) : null;

  if (!merchant) return { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) };
  if (merchant.status !== "active") {
    return { ok: false, response: Response.json({ error: "merchant_suspended" }, { status: 403 }) };
  }
  return { ok: true, merchant };
}

export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  return safeEqual(signBody(rawBody, secret), signature);
}
