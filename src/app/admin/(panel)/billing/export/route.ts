import { getAccess } from "@/features/auth/services/merchant-session.service";
import { csvResponse, listBilling } from "@/features/accounting/services/accounting.service";

export async function GET() {
  const access = await getAccess();
  if (!access || !access.can("wallet.read")) return new Response("forbidden", { status: 403 });
  const months = await listBilling(access.merchant.id);
  return csvResponse(
    "billing",
    ["เดือน", "รายการฝาก", "ยอดรวม (บาท)", "ค่าบริการ (บาท)"],
    months.map((m) => [m.month, String(m.deposits), (m.volume / 100).toFixed(2), (m.fee / 100).toFixed(2)]),
  );
}
