import { requireApiKey } from "@/features/auth/services/api-auth.service";
import { getDeposit, toDepositStatusResponse } from "@/features/deposits";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const id = Number((await params).id);
  const deposit = Number.isInteger(id) ? await getDeposit(id) : undefined;
  if (!deposit) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(toDepositStatusResponse(deposit));
}
