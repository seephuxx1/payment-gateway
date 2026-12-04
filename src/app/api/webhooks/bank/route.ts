import { processBankEvent, validateBankWebhook } from "@/features/bank-events";
import { verifyWebhookSignature } from "@/features/auth/services/api-auth.service";

export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-signature"))) {
    return Response.json({ error: "bad_signature" }, { status: 401 });
  }

  const validation = validateBankWebhook(raw);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });

  return Response.json(await processBankEvent(validation.value));
}
