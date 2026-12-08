import { requestOrigin } from "@/shared/utils/origin";
import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { getDeposit, toDepositStatusResponse } from "@/features/deposits";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "deposits:read");
  if (!auth.ok) return auth.response;

  const id = Number((await params).id);
  const deposit = Number.isInteger(id) ? await getDeposit(auth.merchant.id, id) : undefined;
  if (!deposit) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(toDepositStatusResponse(deposit, requestOrigin(request)));
}
