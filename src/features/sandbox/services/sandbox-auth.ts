import type { ApiScope } from "@/features/api-keys";
import { authenticateRequest, type ApiAuthResult } from "@/features/auth/services/api-auth.service";
import { isSandbox } from "./sandbox.service";

/** Like authenticateRequest, but only a test key may call these endpoints: a live key gets 403 and changes nothing. */
export async function authenticateSandboxRequest(request: Request, scope: ApiScope): Promise<ApiAuthResult> {
  const auth = await authenticateRequest(request, scope);
  if (!auth.ok) return auth;
  if (!isSandbox(auth.merchant)) {
    return { ok: false, response: Response.json({ error: "sandbox_only" }, { status: 403 }) };
  }
  return auth;
}
