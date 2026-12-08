import { getCheckout } from "@/features/checkout/services/checkout.service";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const data = await getCheckout((await params).token);
  if (!data) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json(
    { status: data.status, paidAt: data.paidAt, expiresAt: data.expiresAt },
    { headers: { "cache-control": "no-store" } },
  );
}
