import { MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/config/constants";
import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import {
  createDeposit,
  toCreatedDepositResponse,
  validateDepositAmount,
  validateDepositOptions,
  getDepositByExternalRef,
  toDepositStatusResponse,
  type CreateDepositBody,
} from "@/features/deposits";
import { getUser } from "@/features/users";
import { formatSatang } from "@/shared/utils/money";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request);
  if (!auth.ok) return auth.response;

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
  if (!Number.isInteger(userId) || !(await getUser(auth.merchant.id, userId))) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }

  const options = validateDepositOptions(body);
  if (!options.ok) return Response.json({ error: options.error }, { status: 400 });

  const result = await createDeposit(auth.merchant.id, userId, amount.baseSatang, options.value);
  if (!result.ok) {
    if (result.error === "receiver_not_configured") {
      return Response.json({ error: "receiver_not_configured" }, { status: 409 });
    }
    if (result.error === "external_ref_conflict") {
      return Response.json({ error: "external_ref_conflict" }, { status: 409 });
    }
    return Response.json({ error: "busy_try_again_later" }, { status: 503 });
  }

  return Response.json(toCreatedDepositResponse(result.deposit, result.receiver), {
    status: result.existing ? 200 : 201,
  });
}

export async function GET(request: Request) {
  const auth = await authenticateRequest(request);
  if (!auth.ok) return auth.response;

  const externalRef = new URL(request.url).searchParams.get("externalRef");
  if (!externalRef) return Response.json({ error: "external_ref_required" }, { status: 400 });

  const deposit = await getDepositByExternalRef(auth.merchant.id, externalRef);
  if (!deposit) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(toDepositStatusResponse(deposit));
}
