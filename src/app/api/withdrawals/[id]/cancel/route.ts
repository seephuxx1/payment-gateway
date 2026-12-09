import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { toWithdrawalResponse, withdrawalErrorResponse } from "@/features/withdrawals/responses/withdrawal.response";
import { parseId } from "@/shared/utils/request";
import { cancelWithdrawal } from "@/features/withdrawals/services/withdrawal.service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "withdrawals:write");
  if (!auth.ok) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return withdrawalErrorResponse("not_found");
  const result = await cancelWithdrawal(auth.merchant.id, id, { type: "api", name: "API" });
  return result.ok ? Response.json(toWithdrawalResponse(result.withdrawal)) : withdrawalErrorResponse(result.error);
}
