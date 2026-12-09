import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { getUser, toUserBalanceResponse } from "@/features/users";
import { jsonError, parseId } from "@/shared/utils/request";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "users:read");
  if (!auth.ok) return auth.response;

  const id = parseId((await params).id);
  const user = id === null ? undefined : await getUser(auth.merchant.id, id);
  if (!user) return jsonError({ error: "not_found" }, 404);

  return Response.json(toUserBalanceResponse(user));
}
