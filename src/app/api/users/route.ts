import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { isBankCode } from "@/features/banks";
import {
  findUserByAccount,
  registerUser,
  toCreatedUserResponse,
  toUserBalanceResponse,
  validateRegisterUserBody,
  type RegisterUserBody,
} from "@/features/users";
import { jsonError, readJsonBody } from "@/shared/utils/request";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request, "users:write");
  if (!auth.ok) return auth.response;

  const body = await readJsonBody<RegisterUserBody>(request);
  if (!body.ok) return jsonError({ error: body.error }, body.status);

  const validation = validateRegisterUserBody(body.value);
  if (!validation.ok) return jsonError({ error: validation.error }, 400);

  const result = await registerUser(auth.merchant.id, validation.value);
  if (!result.ok) {
    // Hand back the id of the existing customer so an integration that lost it can carry on.
    const existing = await findUserByAccount(auth.merchant.id, validation.value.bank, validation.value.accountNo);
    return Response.json({ error: "account_already_registered", id: existing?.id ?? null }, { status: 409 });
  }

  return Response.json(toCreatedUserResponse(result.user), { status: 201 });
}

/** Look a customer up by the bank account they registered: GET /api/users?bank=KBANK&accountNo=1234567890 */
export async function GET(request: Request) {
  const auth = await authenticateRequest(request, "users:read");
  if (!auth.ok) return auth.response;

  const params = new URL(request.url).searchParams;
  const bank = (params.get("bank") ?? "").trim();
  const accountNo = (params.get("accountNo") ?? "").replace(/[\s-]/g, "");
  if (!isBankCode(bank) || !/^\d{10,15}$/.test(accountNo)) return jsonError({ error: "invalid_query" }, 400);

  const user = await findUserByAccount(auth.merchant.id, bank, accountNo);
  if (!user) return jsonError({ error: "not_found" }, 404);
  return Response.json(toUserBalanceResponse(user));
}
