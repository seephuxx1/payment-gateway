import { requestOrigin } from "@/shared/utils/origin";
import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { getDeposit, toDepositStatusResponse } from "@/features/deposits";
import { jsonError, parseId } from "@/shared/utils/request";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "deposits:read");
  if (!auth.ok) return auth.response;

  const id = parseId((await params).id);
  const deposit = id === null ? undefined : await getDeposit(auth.merchant.id, id);
  if (!deposit) return jsonError({ error: "not_found" }, 404);

  return Response.json(toDepositStatusResponse(deposit, requestOrigin(request)));
}
