import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { bankName } from "@/features/banks";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { WITHDRAWAL_STATUS_LABEL, WITHDRAWAL_STATUS_TONE, withdrawalRef } from "../constants/withdrawal-display";
import type { WithdrawalStatus } from "../models/withdrawal.model";
import { countPendingWithdrawals, listWithdrawals } from "../services/withdrawal.service";
import { WithdrawalRowActions } from "./withdrawal-row-actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS: { value: WithdrawalStatus | "all"; label: string }[] = [
  { value: "pending", label: "รอตรวจสอบ" },
  { value: "approved", label: "รอโอน" },
  { value: "paid", label: "โอนแล้ว" },
  { value: "rejected", label: "ปฏิเสธ" },
  { value: "all", label: "ทั้งหมด" },
];

export async function WithdrawalsView({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAccess("withdrawals.read");
  const raw = await searchParams;
  const requested = (Array.isArray(raw.status) ? raw.status[0] : raw.status) as string | undefined;
  const status = TABS.some((tab) => tab.value === requested) ? (requested as WithdrawalStatus | "all") : "pending";
  const q = ((Array.isArray(raw.q) ? raw.q[0] : raw.q) ?? "").slice(0, 60);
  const [rows, counts] = await Promise.all([
    listWithdrawals(access.merchant.id, { status, q }),
    countPendingWithdrawals(access.merchant.id),
  ]);
  const canManage = access.can("withdrawals.manage");

  return (
    <>
      <PageTitle
        title="คำขอถอน"
        subtitle={
          access.merchant.withdraw_enabled
            ? "ตรวจสอบและโอนเงินให้ลูกค้า ถ้าโอนจากบัญชีที่เชื่อมต่อ Payment ระบบจะยืนยัน “โอนแล้ว” ให้เองจากข้อความเงินออก"
            : "ร้านนี้ยังไม่เปิดให้ถอนเครดิต เปิดได้ที่หน้าตั้งค่า"
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-black/[0.05] p-0.5 text-xs font-medium">
          {TABS.map((tab) => (
            <Link
              key={tab.value}
              href={`${ROUTES.adminWithdrawals}?status=${tab.value}`}
              aria-current={status === tab.value ? "true" : undefined}
              className={`shrink-0 rounded-full px-3.5 py-1.5 whitespace-nowrap transition ${
                status === tab.value ? "bg-white text-ink shadow-sm" : "text-black/50 hover:text-ink"
              }`}
            >
              {tab.label}
              {tab.value === "pending" && counts.pending > 0 && (
                <span className="ml-1.5 text-amber-400">{counts.pending}</span>
              )}
              {tab.value === "approved" && counts.approved > 0 && (
                <span className="ml-1.5 text-amber-400">{counts.approved}</span>
              )}
            </Link>
          ))}
        </div>
        <form method="get" className="flex gap-2">
          <input type="hidden" name="status" value={status} />
          <input
            name="q"
            defaultValue={q}
            placeholder="ค้นหาชื่อหรือเลขที่"
            className="h-9 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/30 focus:border-black/40"
          />
        </form>
      </div>

      <Card>
        {rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-black/40">ไม่มีรายการ</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm max-sm:whitespace-normal sm:whitespace-nowrap">
              <thead>
                <tr className="border-b border-black/[0.06] text-xs text-black/45">
                  <th className="max-sm:hidden px-5 py-3 font-medium">รายการ</th>
                  <th className="px-3 py-3 font-medium">ลูกค้า</th>
                  <th className="px-3 py-3 text-right font-medium">ยอดถอน</th>
                  <th className="max-sm:hidden px-3 py-3 text-right font-medium">ต้องโอน</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">โอนเข้าบัญชี</th>
                  <th className="px-3 py-3 font-medium">สถานะ</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {rows.map((row) => (
                  <tr key={row.id} className="align-top transition-colors hover:bg-black/[0.02]">
                    <td className="max-sm:hidden px-5 py-3">
                      <div className="font-mono text-xs font-medium">{withdrawalRef(row.id)}</div>
                      <div className="text-[11px] text-black/35">{formatDateTime(row.requested_at)}</div>
                    </td>
                    <td className="px-3 py-3">
                      <Link href={`${ROUTES.adminCustomers}/${row.user_id}`} className="hover:underline">
                        {row.first_name} {row.last_name}
                      </Link>
                    </td>
                    <td className="num px-3 py-3 text-right">฿{formatBaht(row.amount_satang)}</td>
                    <td className="max-sm:hidden num px-3 py-3 text-right font-semibold">
                      ฿{formatBaht(row.net_satang)}
                      {row.fee_satang > 0 && (
                        <div className="text-[11px] font-normal text-black/35">
                          ค่าธรรมเนียม ฿{formatBaht(row.fee_satang)}
                        </div>
                      )}
                    </td>
                    <td className="max-sm:hidden px-3 py-3">
                      <div className="font-mono text-xs">{row.dest_account_no}</div>
                      <div className="text-[11px] text-black/40">
                        {bankName(row.dest_bank)} · {row.dest_account_name}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={WITHDRAWAL_STATUS_TONE[row.status]}>{WITHDRAWAL_STATUS_LABEL[row.status]}</Badge>
                      {row.paid_via && (
                        <div className="mt-1 text-[11px] text-black/35">
                          {row.paid_via === "auto" ? "ยืนยันอัตโนมัติ" : "ยืนยันโดยทีมงาน"}
                        </div>
                      )}
                      {row.reject_reason && <div className="mt-1 text-[11px] text-black/35">{row.reject_reason}</div>}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canManage && (row.status === "pending" || row.status === "approved") && (
                        <WithdrawalRowActions id={row.id} status={row.status} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
