import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { toWithdrawalResponse } from "@/features/withdrawals/responses/withdrawal.response";
import { parseId } from "@/shared/utils/request";
import { getWithdrawal } from "@/features/withdrawals/services/withdrawal.service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "withdrawals:read");
  if (!auth.ok) return auth.response;
  const id = parseId((await params).id);
  const row = id === null ? undefined : await getWithdrawal(auth.merchant.id, id);
  if (!row) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(toWithdrawalResponse(row));
}
