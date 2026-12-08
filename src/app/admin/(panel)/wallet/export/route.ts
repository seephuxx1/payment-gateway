import { getAccess } from "@/features/auth/services/merchant-session.service";
import {
  LEDGER_REASON_LABEL,
  csvResponse,
  listLedger,
  parseLedgerFilters,
} from "@/features/accounting/services/accounting.service";

export async function GET(request: Request) {
  const access = await getAccess();
  if (!access || !access.can("wallet.read")) return new Response("forbidden", { status: 403 });
  const f = parseLedgerFilters(Object.fromEntries(new URL(request.url).searchParams));
  const { rows } = await listLedger(access.merchant.id, f, 1, 5000);
  const stamp = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().replace("T", " ").slice(0, 19);
  return csvResponse(
    "ledger",
    ["เวลา", "ลูกค้า", "ประเภท", "จำนวน (บาท)", "หมายเหตุ"],
    rows.map((r) => [
      stamp(r.created_at),
      r.user_name,
      LEDGER_REASON_LABEL[r.reason] ?? r.reason,
      (r.delta_satang / 100).toFixed(2),
      r.note ?? "",
    ]),
  );
}
