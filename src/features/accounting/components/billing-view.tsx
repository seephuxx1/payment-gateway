import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { Card, PageTitle } from "@/shared/ui/panel";
import { formatBaht } from "@/shared/utils/money";
import { listBilling } from "../services/accounting.service";

export async function BillingView() {
  const access = await requireAccess("wallet.read");
  const { merchant } = access;
  const months = await listBilling(merchant.id);
  const feeText =
    merchant.fee_bps === 0 && merchant.fee_fixed_satang === 0
      ? "ยังไม่มีค่าบริการ"
      : `${merchant.fee_bps / 100}%${merchant.fee_fixed_satang ? ` + ฿${formatBaht(merchant.fee_fixed_satang)}` : ""} ต่อรายการฝาก`;

  return (
    <>
      <PageTitle
        title="ค่าบริการ"
        subtitle="สรุปค่าบริการแพลตฟอร์มรายเดือน เงินลูกค้าเข้าบัญชีร้านโดยตรง ค่าบริการเรียกเก็บแยกตามสรุปนี้"
        actions={
          <Link
            href={`${ROUTES.adminBilling}/export`}
            prefetch={false}
            className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3.5 text-sm text-black/70 hover:text-ink"
          >
            ส่งออก CSV
          </Link>
        }
      />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/[0.06]">
          <div className="text-xs text-black/45">อัตราปัจจุบัน</div>
          <div className="mt-1 text-lg font-semibold">{feeText}</div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/[0.06]">
          <div className="text-xs text-black/45">ยอดฝากต่อรายการ</div>
          <div className="num mt-1 text-lg font-semibold">
            ฿{formatBaht(merchant.min_deposit_satang)} – ฿{formatBaht(merchant.max_deposit_satang)}
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/[0.06]">
          <div className="text-xs text-black/45">ค่าบริการสะสมทั้งหมด</div>
          <div className="num mt-1 text-lg font-semibold">฿{formatBaht(months.reduce((s, m) => s + m.fee, 0))}</div>
        </div>
      </div>
      <Card title="รายเดือน">
        {months.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-black/40">ยังไม่มีรายการฝากที่สำเร็จ</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-black/[0.06] text-xs text-black/45">
                <th className="px-5 py-3 font-medium">เดือน</th>
                <th className="px-3 py-3 text-right font-medium">รายการฝาก</th>
                <th className="px-3 py-3 text-right font-medium">ยอดรวม</th>
                <th className="px-5 py-3 text-right font-medium">ค่าบริการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {months.map((m) => (
                <tr key={m.month}>
                  <td className="px-5 py-3 font-mono text-xs">{m.month}</td>
                  <td className="num px-3 py-3 text-right">{m.deposits}</td>
                  <td className="num px-3 py-3 text-right">฿{formatBaht(m.volume)}</td>
                  <td className="num px-5 py-3 text-right font-medium">฿{formatBaht(m.fee)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
