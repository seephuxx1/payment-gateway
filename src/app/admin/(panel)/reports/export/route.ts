import { connection } from "next/server";
import { csvResponse } from "@/features/accounting/services/accounting.service";
import { getAccess } from "@/features/auth/services/merchant-session.service";
import { estimatedProfit, getReport, netCash, parseRange } from "@/features/reports/services/report.service";

export async function GET(request: Request) {
  await connection();
  const access = await getAccess();
  if (!access || !access.can("wallet.read")) return new Response("forbidden", { status: 403 });
  const now = Date.now();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const report = await getReport(access.merchant.id, parseRange(params, now), now);
  const baht = (satang: number) => (satang / 100).toFixed(2);
  const rows = report.days.map((d) => [
    d.day,
    String(d.depositCount),
    baht(d.deposits),
    String(d.withdrawalCount),
    baht(d.withdrawalsGross),
    baht(d.withdrawalsNet),
    baht(d.withdrawalFees),
    baht(d.platformFees),
    baht(d.creditRemoved),
    baht(d.creditGiven),
    baht(netCash(d)),
    baht(estimatedProfit(d)),
  ]);
  return csvResponse(
    "report",
    [
      "วันที่",
      "รายการฝาก",
      "ยอดฝาก (บาท)",
      "รายการถอน",
      "ยอดขอถอน (บาท)",
      "ยอดโอนจริง (บาท)",
      "ค่าธรรมเนียมถอน (บาท)",
      "ค่าบริการแพลตฟอร์ม (บาท)",
      "เครดิตที่หักออก (บาท)",
      "เครดิตที่เพิ่มให้ (บาท)",
      "เงินสดสุทธิ (บาท)",
      "กำไรโดยประมาณ (บาท)",
    ],
    rows,
  );
}
