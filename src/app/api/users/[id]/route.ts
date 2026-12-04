import { requireApiKey } from "@/lib/auth";
import { formatSatang } from "@/lib/money";
import { getUser } from "@/lib/services";

// GET /api/users/:id — ดูเครดิตคงเหลือ
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const id = Number((await params).id);
  const user = Number.isInteger(id) ? await getUser(id) : undefined;
  if (!user) return Response.json({ error: "not_found" }, { status: 404 });

  return Response.json({
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    bank: user.bank,
    balance: formatSatang(user.balance_satang),
  });
}
