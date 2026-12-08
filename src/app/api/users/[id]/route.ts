import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { getUser, toUserBalanceResponse } from "@/features/users";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateRequest(request, "users:read");
  if (!auth.ok) return auth.response;

  const id = Number((await params).id);
  const user = Number.isInteger(id) ? await getUser(auth.merchant.id, id) : undefined;
  if (!user) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(toUserBalanceResponse(user));
}
