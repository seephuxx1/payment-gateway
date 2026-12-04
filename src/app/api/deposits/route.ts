import { requireApiKey } from "@/lib/auth";
import { formatSatang } from "@/lib/money";
import { createDeposit, getUser, MAX_DEPOSIT_SATANG, MIN_DEPOSIT_SATANG } from "@/lib/services";

// POST /api/deposits — ลูกค้าขอฝากเงิน -> คืน "ยอดที่ต้องโอน" (มีเศษสตางค์ไม่ซ้ำ) + บัญชีผู้รับเงิน
export async function POST(request: Request) {
  const denied = requireApiKey(request);
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as {
    userId?: unknown;
    amountBaht?: unknown;
  } | null;

  const userId = Number(body?.userId);
  const amountBaht = Number(body?.amountBaht);
  // รับเฉพาะบาทเต็ม (ไม่มีสตางค์) เพราะเศษสตางค์เราเป็นคนเติมเอง
  if (!Number.isInteger(amountBaht)) {
    return Response.json({ error: "invalid_amount" }, { status: 400 });
  }
  const baseSatang = amountBaht * 100;
  if (baseSatang < MIN_DEPOSIT_SATANG || baseSatang > MAX_DEPOSIT_SATANG) {
    return Response.json(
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

  const result = await createDeposit(userId, baseSatang);
  if (!result.ok) {
    return result.error === "receiver_not_configured"
      ? Response.json({ error: "receiver_not_configured" }, { status: 409 })
      : Response.json({ error: "busy_try_again_later" }, { status: 503 });
  }
  const { deposit: dep, receiver } = result;
  return Response.json(
    {
      id: dep.id,
      status: dep.status,
      payAmount: formatSatang(dep.amount_satang),
      expiresAt: new Date(dep.expires_at).toISOString(),
      payTo: {
        bank: receiver.bank,
        accountNo: receiver.accountNo,
        accountName: receiver.accountName,
      },
    },
    { status: 201 },
  );
}
