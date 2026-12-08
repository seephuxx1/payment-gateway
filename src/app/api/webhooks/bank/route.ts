import { authenticateRequest, verifyWebhookSignature } from "@/features/auth/services/api-auth.service";
import { processBankEvent, validateBankWebhook } from "@/features/bank-events";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request);
  if (!auth.ok) return auth.response;

  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-signature"), auth.merchant.webhook_secret)) {
    return Response.json({ error: "bad_signature" }, { status: 401 });
  }

  const validation = validateBankWebhook(raw);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });

  return Response.json(await processBankEvent(auth.merchant.id, validation.value));
}
