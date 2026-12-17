import { authenticateSandboxRequest, creditTestUser } from "@/features/sandbox";
import { parseBahtToSatang } from "@/shared/utils/money";
import { jsonError, parseId, readJsonBody } from "@/shared/utils/request";
import { formatSatang } from "@/shared/utils/money";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateSandboxRequest(request, "users:write");
  if (!auth.ok) return auth.response;

  const id = parseId((await params).id);
  if (id === null) return Response.json({ error: "not_found" }, { status: 404 });

  const body = await readJsonBody<{ amountBaht?: unknown }>(request);
  if (!body.ok) return jsonError({ error: body.error }, body.status);
  const baht = Number(body.value.amountBaht);
  const satang = Number.isFinite(baht) ? parseBahtToSatang(baht.toFixed(2)) : null;
  if (satang === null) return Response.json({ error: "invalid_amount" }, { status: 400 });

  const result = await creditTestUser(auth.merchant, id, satang);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.error === "not_found" ? 404 : 400 });
  return Response.json({ userId: id, balance: formatSatang(result.balanceSatang) });
}
