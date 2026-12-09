import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { getUser } from "@/features/users";
import { toWithdrawalResponse, withdrawalErrorResponse } from "@/features/withdrawals/responses/withdrawal.response";
import { listWithdrawals, requestWithdrawal } from "@/features/withdrawals/services/withdrawal.service";
import { jsonError, parseId, readJsonBody } from "@/shared/utils/request";

const EXTERNAL_REF = /^[\w.:-]{1,64}$/;

export async function POST(request: Request) {
  const auth = await authenticateRequest(request, "withdrawals:write");
  if (!auth.ok) return auth.response;
  const { merchant } = auth;

  const body = await readJsonBody<{ userId?: unknown; amountBaht?: unknown; externalRef?: unknown }>(request);
  if (!body.ok) return jsonError({ error: body.error }, body.status);

  const amount = body.value.amountBaht;
  if (
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6 ||
    amount > 1e9
  ) {
    return jsonError({ error: "invalid_amount" }, 400);
  }

  let externalRef: string | null = null;
  if (body.value.externalRef !== undefined && body.value.externalRef !== null) {
    if (typeof body.value.externalRef !== "string" || !EXTERNAL_REF.test(body.value.externalRef)) {
      return jsonError({ error: "invalid_external_ref" }, 400);
    }
    externalRef = body.value.externalRef;
  }

  const userId = parseId(body.value.userId);
  if (userId === null || !(await getUser(merchant.id, userId))) return jsonError({ error: "user_not_found" }, 404);

  const result = await requestWithdrawal(
    merchant,
    userId,
    Math.round(amount * 100),
    { type: "api", name: "API" },
    { externalRef },
  );
  if (!result.ok) {
    if (result.error === "below_min" || result.error === "above_max") {
      return Response.json(
        {
          error: "amount_out_of_range",
          min: (merchant.min_withdraw_satang / 100).toFixed(2),
          max: (merchant.max_withdraw_satang / 100).toFixed(2),
        },
        { status: 400 },
      );
    }
    return withdrawalErrorResponse(result.error);
  }
  return Response.json(toWithdrawalResponse(result.withdrawal), { status: result.replay ? 200 : 201 });
}

export async function GET(request: Request) {
  const auth = await authenticateRequest(request, "withdrawals:read");
  if (!auth.ok) return auth.response;
  const status = new URL(request.url).searchParams.get("status");
  const allowed = ["pending", "approved", "paid", "rejected", "cancelled"];
  const rows = await listWithdrawals(auth.merchant.id, {
    status: allowed.includes(status ?? "") ? (status as "pending") : "all",
    limit: 100,
  });
  return Response.json({ withdrawals: rows.map(toWithdrawalResponse) });
}
