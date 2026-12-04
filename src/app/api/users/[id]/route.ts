import { requireApiKey } from "@/features/auth/services/api-auth.service";
import { getUser, toUserBalanceResponse } from "@/features/users";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const id = Number((await params).id);
  const user = Number.isInteger(id) ? await getUser(id) : undefined;
  if (!user) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(toUserBalanceResponse(user));
}
