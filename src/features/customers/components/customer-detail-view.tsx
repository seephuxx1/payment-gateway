import Link from "next/link";
import { nowMs } from "@/shared/utils/clock";
import { notFound } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { bankName } from "@/features/banks";
import { DepositStatusBadge } from "@/features/deposits/components/status-badge";
import { referenceOf } from "@/features/deposits/constants/deposit-display";
import { WITHDRAWAL_STATUS_LABEL, withdrawalRef } from "@/features/withdrawals";
import { Icon } from "@/shared/ui/icons";
import { Badge, Card } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { getCustomerDetail } from "../services/customer.service";
import { CustomerActions } from "./customer-actions";

const REASON: Record<string, string> = {
  deposit: "ฝากเงิน",
  withdrawal: "ถอนเครดิต",
  withdrawal_refund: "คืนเครดิตจากการถอน",
  adjustment: "ปรับยอดโดยทีมงาน",
};

export async function CustomerDetailView({ id }: { id: number }) {
  const access = await requireAccess("customers.read");
  const detail = await getCustomerDetail(access.merchant.id, id);
  if (!detail) notFound();
  const { user, stats, deposits, withdrawals, ledger } = detail;
  const now = nowMs();

  return (
    <>
      <Link
        href={ROUTES.adminCustomers}
        className="mb-5 inline-flex items-center gap-1 text-sm text-black/50 transition hover:text-ink"
      >
        <Icon name="chevronLeft" className="h-4 w-4" />
        ลูกค้าทั้งหมด
      </Link>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-semibold tracking-tight">
              {user.first_name} {user.last_name}
            </h1>
            {user.blocked_at && <Badge tone="rose">ระงับ</Badge>}
          </div>
          <p className="mt-1.5 text-sm text-black/45">
            {user.username ? `@${user.username} · ` : ""}
            {bankName(user.bank)} •••• {user.account_no.slice(-4)} · สมัคร {formatDateTime(user.created_at)}
          </p>
        </div>
        <div className="text-right">
          <div className="text-xs text-black/45">เครดิตคงเหลือ</div>
          <div className="num text-[32px] leading-tight font-semibold">฿{formatBaht(user.balance_satang)}</div>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          ["ฝากสะสม", `฿${formatBaht(stats.depositSatang)}`, `${stats.depositCount} รายการ`],
          ["ถอนสำเร็จสะสม", `฿${formatBaht(stats.withdrawnSatang)}`, "ยอดที่โอนให้ลูกค้าแล้ว"],
          ["คำขอถอนค้าง", String(stats.pendingWithdrawals), "รอตรวจสอบหรือรอโอน"],
          ["เลขที่บัญชีลูกค้า", user.account_no, bankName(user.bank)],
        ].map(([label, value, hint]) => (
          <Card key={label} className="p-5">
            <div className="text-[13px] text-black/50">{label}</div>
            <div className="num mt-2 truncate text-[22px] font-semibold">{value}</div>
            <div className="mt-1 text-xs text-black/35">{hint}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Card title="สมุดบัญชีเครดิต (20 รายการล่าสุด)">
            {ledger.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-black/35">ยังไม่มีความเคลื่อนไหว</p>
            ) : (
              <ul className="divide-y divide-black/[0.05]">
                {ledger.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium">{REASON[entry.reason] ?? entry.reason}</div>
                      <div className="truncate text-xs text-black/40">
                        {formatDateTime(entry.created_at)}
                        {entry.note ? ` · ${entry.note}` : ""}
                        {entry.actor ? ` · โดย ${entry.actor}` : ""}
                      </div>
                    </div>
                    <div
                      className={`num shrink-0 font-semibold ${entry.delta_satang > 0 ? "text-emerald-400" : "text-black/70"}`}
                    >
                      {entry.delta_satang > 0 ? "+" : "−"}฿{formatBaht(Math.abs(entry.delta_satang))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="รายการฝากล่าสุด">
            {deposits.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-black/35">ยังไม่มี</p>
            ) : (
              <ul className="divide-y divide-black/[0.05]">
                {deposits.map((deposit) => (
                  <li key={deposit.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <div>
                      <Link
                        href={`${ROUTES.adminPayments}/${deposit.id}`}
                        className="font-mono text-xs hover:underline"
                      >
                        {referenceOf(deposit.id)}
                      </Link>
                      <div className="text-xs text-black/40">{formatDateTime(deposit.created_at)}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="num font-semibold">฿{formatBaht(deposit.amount_satang)}</span>
                      <DepositStatusBadge deposit={deposit} now={now} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {withdrawals.length > 0 && (
            <Card title="คำขอถอนล่าสุด">
              <ul className="divide-y divide-black/[0.05]">
                {withdrawals.map((w) => (
                  <li key={w.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <div>
                      <span className="font-mono text-xs">{withdrawalRef(w.id)}</span>
                      <div className="text-xs text-black/40">{formatDateTime(w.requested_at)}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="num font-semibold">฿{formatBaht(w.amount_satang)}</span>
                      <span className="text-xs text-black/50">{WITHDRAWAL_STATUS_LABEL[w.status]}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-6 self-start">
          {access.can("payments.manage") && (
            <Card title="ลูกค้าโอนจากบัญชีอื่น">
              <div className="space-y-3 px-5 py-4">
                <p className="text-xs leading-relaxed text-black/50">
                  ลูกค้าส่งสลิปมาทาง LINE: แนบสลิปและกรอกยอดตามสลิป ระบบเติมเครดิตให้และเก็บสลิปไว้เป็นหลักฐาน
                </p>
                <Link
                  href={`${ROUTES.adminPayments}/slip?user=${user.id}`}
                  className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-ink px-4 text-sm font-medium text-white transition hover:opacity-85"
                >
                  เติมเครดิตจากสลิป
                </Link>
              </div>
            </Card>
          )}
          {access.can("customers.manage") && (
            <Card title="จัดการลูกค้า">
              <CustomerActions userId={user.id} blocked={Boolean(user.blocked_at)} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
