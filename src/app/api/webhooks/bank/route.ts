import { authenticateRequest, verifyWebhookSignature } from "@/features/auth/services/api-auth.service";
import { parseBankMessage, processBankEvent, validateBankWebhook } from "@/features/bank-events";
import { getReceiverById, resolveReceiverForMask } from "@/features/receivers/services/receiver.service";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request, "bank:ingest");
  if (!auth.ok) return auth.response;

  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-signature"), auth.merchant.webhook_secret)) {
    return Response.json({ error: "bad_signature" }, { status: 401 });
  }

  const validation = validateBankWebhook(raw);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });

  let receiverId: number | null = null;
  try {
    const requested = Number((JSON.parse(raw) as { receiverId?: unknown }).receiverId);
    if (Number.isInteger(requested) && requested > 0) receiverId = requested;
  } catch {}

  if (receiverId) {
    if (!(await getReceiverById(auth.merchant.id, receiverId))) {
      return Response.json({ error: "receiver_not_found" }, { status: 404 });
    }
  } else {
    const mask = parseBankMessage(validation.value.text)?.accountMask ?? "";
    const resolved = await resolveReceiverForMask(auth.merchant.id, mask);
    if (!resolved.ok)
      return Response.json({ error: resolved.error }, { status: resolved.error === "receiver_ambiguous" ? 409 : 404 });
    receiverId = resolved.receiver.id;
  }

  return Response.json(await processBankEvent(auth.merchant.id, receiverId, validation.value));
}
