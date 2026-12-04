import { requireApiKey } from "@/lib/auth";
import { formatSatang } from "@/lib/money";
import { getDeposit } from "@/lib/services";

// GET /api/deposits/:id — หน้าบ้าน poll สถานะ (pending | paid | expired)
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const id = Number((await params).id);
  const dep = Number.isInteger(id) ? await getDeposit(id) : undefined;
  if (!dep) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json({
    id: dep.id,
    userId: dep.user_id,
    status: dep.status,
    payAmount: formatSatang(dep.amount_satang),
    expiresAt: new Date(dep.expires_at).toISOString(),
    paidAt: dep.paid_at ? new Date(dep.paid_at).toISOString() : null,
  });
}
