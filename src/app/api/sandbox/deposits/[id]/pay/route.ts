import { getDeposit, toDepositStatusResponse } from "@/features/deposits";
import { authenticateSandboxRequest, simulateDepositPaid } from "@/features/sandbox";
import { requestOrigin } from "@/shared/utils/origin";
import { parseId } from "@/shared/utils/request";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateSandboxRequest(request, "deposits:write");
  if (!auth.ok) return auth.response;

  const id = parseId((await params).id);
  if (id === null) return Response.json({ error: "not_found" }, { status: 404 });

  const result = await simulateDepositPaid(auth.merchant, id);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.error === "not_found" ? 404 : 409 });
  }
  const deposit = await getDeposit(auth.merchant.id, id);
  return Response.json(toDepositStatusResponse(deposit!, requestOrigin(request)));
}
