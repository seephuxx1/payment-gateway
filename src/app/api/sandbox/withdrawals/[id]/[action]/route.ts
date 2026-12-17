import {
  approveWithdrawal,
  getWithdrawal,
  markWithdrawalPaid,
  rejectWithdrawal,
} from "@/features/withdrawals/services/withdrawal.service";
import { toWithdrawalResponse, withdrawalErrorResponse } from "@/features/withdrawals/responses/withdrawal.response";
import { authenticateSandboxRequest, SANDBOX_ACTOR } from "@/features/sandbox";
import { parseId, readJsonBody } from "@/shared/utils/request";

/** Plays the shop's staff for a test withdrawal: approve, mark paid or reject. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const auth = await authenticateSandboxRequest(request, "withdrawals:write");
  if (!auth.ok) return auth.response;

  const { id: rawId, action } = await params;
  const id = parseId(rawId);
  if (id === null || !["approve", "pay", "reject"].includes(action)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const merchantId = auth.merchant.id;
  let result;
  if (action === "approve") result = await approveWithdrawal(merchantId, id, SANDBOX_ACTOR);
  else if (action === "pay") result = await markWithdrawalPaid(merchantId, id, SANDBOX_ACTOR, "sandbox");
  else {
    const body = await readJsonBody<{ reason?: unknown }>(request);
    const reason = body.ok && typeof body.value.reason === "string" ? body.value.reason.trim().slice(0, 120) : "";
    result = await rejectWithdrawal(merchantId, id, reason || "ปฏิเสธในโหมดทดสอบ", SANDBOX_ACTOR);
  }
  if (!result.ok) return withdrawalErrorResponse(result.error);

  const row = await getWithdrawal(merchantId, id);
  return Response.json(toWithdrawalResponse(row!));
}
