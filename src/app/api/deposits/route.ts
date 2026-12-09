import { authenticateRequest } from "@/features/auth/services/api-auth.service";
import {
  createDeposit,
  getDepositByExternalRef,
  toCreatedDepositResponse,
  toDepositStatusResponse,
  validateDepositAmount,
  validateDepositOptions,
  type CreateDepositBody,
} from "@/features/deposits";
import { getUser } from "@/features/users";
import { jsonError, parseId, readJsonBody } from "@/shared/utils/request";
import { requestOrigin } from "@/shared/utils/origin";
import { formatSatang } from "@/shared/utils/money";

export async function POST(request: Request) {
  const auth = await authenticateRequest(request, "deposits:write");
  if (!auth.ok) return auth.response;
  const { merchant } = auth;

  const parsed = await readJsonBody<CreateDepositBody>(request);
  if (!parsed.ok) return jsonError({ error: parsed.error }, parsed.status);
  const body = parsed.value;
  const userId = parseId(body.userId);

  const amount = validateDepositAmount(body.amountBaht, {
    min: merchant.min_deposit_satang,
    max: merchant.max_deposit_satang,
  });
  if (!amount.ok) {
    return amount.error === "invalid_amount"
      ? Response.json({ error: "invalid_amount" }, { status: 400 })
      : Response.json(
          {
            error: "amount_out_of_range",
            min: formatSatang(merchant.min_deposit_satang),
            max: formatSatang(merchant.max_deposit_satang),
          },
          { status: 400 },
        );
  }
  if (userId === null || !(await getUser(merchant.id, userId))) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }

  const options = validateDepositOptions(body);
  if (!options.ok) return Response.json({ error: options.error }, { status: 400 });

  const result = await createDeposit(merchant.id, userId, amount.baseSatang, options.value);
  if (!result.ok) {
    if (result.error === "receiver_not_configured") {
      return Response.json({ error: "receiver_not_configured" }, { status: 409 });
    }
    if (result.error === "external_ref_conflict") {
      return Response.json({ error: "external_ref_conflict" }, { status: 409 });
    }
    if (result.error === "customer_blocked") {
      return Response.json({ error: "customer_blocked" }, { status: 403 });
    }
    return Response.json({ error: "busy_try_again_later" }, { status: 503 });
  }

  return Response.json(toCreatedDepositResponse(result.deposit, result.receiver, requestOrigin(request)), {
    status: result.existing ? 200 : 201,
  });
}

export async function GET(request: Request) {
  const auth = await authenticateRequest(request, "deposits:read");
  if (!auth.ok) return auth.response;

  const externalRef = new URL(request.url).searchParams.get("externalRef");
  if (!externalRef) return Response.json({ error: "external_ref_required" }, { status: 400 });

  const deposit = await getDepositByExternalRef(auth.merchant.id, externalRef);
  if (!deposit) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json(toDepositStatusResponse(deposit, requestOrigin(request)));
}
