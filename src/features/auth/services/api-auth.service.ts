import { authenticateApiKey, type ApiScope } from "@/features/api-keys";
import type { MerchantRow } from "@/features/merchants";
import { safeEqual, signBody } from "@/shared/security/signature";
import { checkRateLimit } from "./rate-limit.service";

interface ApiContext {
  merchant: MerchantRow;
  keyId: number;
  scopes: string[];
}

export type ApiAuthResult = ({ ok: true } & ApiContext) | { ok: false; response: Response };

export async function authenticateRequest(request: Request, scope?: ApiScope): Promise<ApiAuthResult> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const auth = token ? await authenticateApiKey(token) : null;

  if (!auth) return { ok: false, response: Response.json({ error: "unauthorized" }, { status: 401 }) };
  if (auth.merchant.status === "pending") {
    return { ok: false, response: Response.json({ error: "merchant_pending" }, { status: 403 }) };
  }
  if (auth.merchant.status !== "active") {
    return { ok: false, response: Response.json({ error: "merchant_suspended" }, { status: 403 }) };
  }
  if (scope && !auth.scopes.includes(scope)) {
    return { ok: false, response: Response.json({ error: "insufficient_scope", scope }, { status: 403 }) };
  }

  const limit = checkRateLimit(`key:${auth.keyId}`);
  if (!limit.allowed) {
    return {
      ok: false,
      response: Response.json(
        { error: "rate_limited" },
        { status: 429, headers: { "retry-after": String(limit.retryAfterSeconds) } },
      ),
    };
  }
  return { ok: true, merchant: auth.merchant, keyId: auth.keyId, scopes: auth.scopes };
}

export function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  return safeEqual(signBody(rawBody, secret), signature);
}
