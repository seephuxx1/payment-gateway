import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { registerUser, toCreatedUserResponse, validateRegisterUserBody, type RegisterUserBody } from "@/features/users";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request, "users:write");
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as RegisterUserBody | null;
  const validation = validateRegisterUserBody(body);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });

  const result = await registerUser(auth.merchant.id, validation.value);
  if (!result.ok) return Response.json({ error: "account_already_registered" }, { status: 409 });

  return Response.json(toCreatedUserResponse(result.user), { status: 201 });
}
