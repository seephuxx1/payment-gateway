import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import { toWithdrawalResponse, withdrawalErrorResponse } from "@/features/withdrawals/responses/withdrawal.response";
import { listWithdrawals, requestWithdrawal } from "@/features/withdrawals/services/withdrawal.service";
import { getUser } from "@/features/users";
import { query } from "@/shared/db";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request, "withdrawals:write");
  if (!auth.ok) return auth.response;
  const { merchant } = auth;

  const body = (await request.json().catch(() => null)) as {
    userId?: unknown;
    amountBaht?: unknown;
    externalRef?: unknown;
  } | null;
  const userId = Number(body?.userId);
  const amount = Number(body?.amountBaht);
  if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    return Response.json({ error: "invalid_amount" }, { status: 400 });
  }
  if (!Number.isInteger(userId) || !(await getUser(merchant.id, userId))) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }
  const externalRef = typeof body?.externalRef === "string" ? body.externalRef.trim().slice(0, 64) : "";

  if (externalRef) {
    const existing = await query<{ id: number }>(
      "SELECT id FROM withdrawals WHERE merchant_id = $1 AND external_ref = $2",
      [merchant.id, externalRef],
    );
    if (existing.rows[0]) {
      const { rows } = await query("SELECT * FROM withdrawals WHERE id = $1", [existing.rows[0].id]);
      return Response.json(toWithdrawalResponse(rows[0] as never), { status: 200 });
    }
  }

  const result = await requestWithdrawal(
    merchant,
    userId,
    Math.round(amount * 100),
    { type: "api", name: "API" },
    {
      externalRef: externalRef || null,
    },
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
  return Response.json(toWithdrawalResponse(result.withdrawal), { status: 201 });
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
