import { requireApiKey } from "@/features/auth/services/api-auth.service";
import { cancelDeposit, toDepositStatusResponse } from "@/features/deposits";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const id = Number((await params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "not_found" }, { status: 404 });

  const result = await cancelDeposit(id);
  if (result.ok) return Response.json(toDepositStatusResponse(result.deposit));

  return result.error === "not_found"
    ? Response.json({ error: "not_found" }, { status: 404 })
    : Response.json({ error: result.error }, { status: 409 });
}
