import { MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/config/constants";
import { requireApiKey } from "@/features/auth/services/api-auth.service";
import {
  createDeposit,
  toCreatedDepositResponse,
  validateDepositAmount,
  type CreateDepositBody,
} from "@/features/deposits";
import { getUser } from "@/features/users";
import { formatSatang } from "@/shared/utils/money";

export async function POST(request: Request) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as CreateDepositBody | null;
  const userId = Number(body?.userId);

  const amount = validateDepositAmount(Number(body?.amountBaht));
  if (!amount.ok) {
    return amount.error === "invalid_amount"
      ? Response.json({ error: "invalid_amount" }, { status: 400 })
      : Response.json(
          {
            error: "amount_out_of_range",
            min: formatSatang(MIN_DEPOSIT_SATANG),
            max: formatSatang(MAX_DEPOSIT_SATANG),
          },
          { status: 400 },
        );
  }
  if (!Number.isInteger(userId) || !(await getUser(userId))) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }

  const result = await createDeposit(userId, amount.baseSatang);
  if (!result.ok) {
    return result.error === "receiver_not_configured"
      ? Response.json({ error: "receiver_not_configured" }, { status: 409 })
      : Response.json({ error: "busy_try_again_later" }, { status: 503 });
  }

  return Response.json(toCreatedDepositResponse(result.deposit, result.receiver), { status: 201 });
}
