import { requestOrigin } from "@/shared/utils/origin";
import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { cancelDepositAndNotify, toDepositStatusResponse } from "@/features/deposits";
import { parseId } from "@/shared/utils/request";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "deposits:write");
  if (!auth.ok) return auth.response;

  const id = parseId((await params).id);
  if (id === null) return Response.json({ error: "not_found" }, { status: 404 });

  const result = await cancelDepositAndNotify(auth.merchant.id, id, { type: "api", name: "API" });
  if (result.ok) return Response.json(toDepositStatusResponse(result.deposit, requestOrigin(request)));

  return result.error === "not_found"
    ? Response.json({ error: "not_found" }, { status: 404 })
    : Response.json({ error: result.error }, { status: 409 });
}
