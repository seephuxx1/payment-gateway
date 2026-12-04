import { requireApiKey } from "@/features/auth/services/api-auth.service";
import { registerUser, toCreatedUserResponse, validateRegisterUserBody, type RegisterUserBody } from "@/features/users";

export async function POST(request: Request) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as RegisterUserBody | null;
  const validation = validateRegisterUserBody(body);
  if (!validation.ok) return Response.json({ error: validation.error }, { status: 400 });

  const result = await registerUser(validation.value);
  if (!result.ok) return Response.json({ error: "account_already_registered" }, { status: 409 });

  return Response.json(toCreatedUserResponse(result.user), { status: 201 });
}
