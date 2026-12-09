import Link from "next/link";
import { notFound } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { bankName } from "@/features/banks";
import { Icon } from "@/shared/ui/icons";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { CopyButton } from "@/shared/ui/copy-button";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import {
  PAID_VIA_LONG,
  WITHDRAWAL_STATUS_LABEL,
  WITHDRAWAL_STATUS_TONE,
  withdrawalRef,
} from "../constants/withdrawal-display";
import { assessWithdrawal } from "../services/withdrawal-risk.service";
import { getWithdrawal } from "../services/withdrawal.service";
import { PaymentSlip } from "@/features/slips/components/payment-slip";
import { SaveSlipButton } from "@/features/slips/components/save-slip-button";
import { getWithdrawalSlip } from "@/features/slips/services/slip.service";
import { listContributions } from "../services/pooled-payout.service";
import { PooledPayoutPanel } from "./pooled-payout-panel";
import { RiskChecks, RiskMeter } from "./risk-ui";
import { WithdrawalRowActions } from "./withdrawal-row-actions";
import { query } from "@/shared/db";
import { nowMs } from "@/shared/utils/clock";

interface LedgerLine {
  id: number;
  created_at: number;
  delta_satang: number;
  reason: string;
}

const REASON: Record<string, string> = {
  deposit: "ฝากเงิน",
  withdrawal: "ถอนเงิน",
  withdrawal_refund: "คืนเครดิตจากการถอน",
  adjustment: "ปรับยอดโดยร้าน",
};

function Step({ done, active, title, detail }: { done: boolean; active?: boolean; title: string; detail?: string }) {
  return (
    <li className="group/step relative flex gap-3 pb-5 last:pb-0">
      <span className="absolute top-5 bottom-0 left-[9px] w-px bg-black/10 group-last/step:hidden" aria-hidden />
      <span
        className={`mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
          done ? "bg-ink text-white ring-ink" : active ? "radar-step ring-amber-400/60" : "ring-black/20"
        }`}
      >
        {done && <Icon name="check" className="h-3 w-3" strokeWidth={3} />}
        {active && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
      </span>
      <div>
        <div className={`text-sm font-medium ${done || active ? "" : "text-black/35"}`}>{title}</div>
        {detail && <div className="text-xs text-black/40">{detail}</div>}
      </div>
    </li>
  );
}

export async function WithdrawalDetailView({ id }: { id: number }) {
  const access = await requireAccess("withdrawals.read");
  const withdrawal = await getWithdrawal(access.merchant.id, id);
  if (!withdrawal) notFound();
  const [risk, ledger, slip, contributions] = await Promise.all([
    assessWithdrawal(access.merchant.id, withdrawal),
    query<LedgerLine>(
      "SELECT id, created_at, delta_satang, reason FROM ledger WHERE user_id = $1 ORDER BY id DESC LIMIT 8",
      [withdrawal.user_id],
    ),
    withdrawal.status === "paid" ? getWithdrawalSlip(access.merchant.id, withdrawal.id) : Promise.resolve(null),
    listContributions(access.merchant.id, withdrawal.id),
  ]);
  const open = withdrawal.status === "pending" || withdrawal.status === "approved";
  const decided = withdrawal.decided_at !== null;
  const rejected = withdrawal.status === "rejected" || withdrawal.status === "cancelled";
  const canManage = access.can("withdrawals.manage");

  return (
    <>
      <Link
        href={ROUTES.adminWithdrawals}
        className="mb-5 inline-flex items-center gap-1 text-sm text-black/50 transition hover:text-ink"
      >
        <Icon name="chevronLeft" className="h-4 w-4" /> คำขอถอนทั้งหมด
      </Link>
      <PageTitle
        title={withdrawalRef(withdrawal.id)}
        subtitle={`ขอเมื่อ ${formatDateTime(withdrawal.requested_at)}`}
        actions={
          <Badge tone={WITHDRAWAL_STATUS_TONE[withdrawal.status]}>{WITHDRAWAL_STATUS_LABEL[withdrawal.status]}</Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card title="ยอดที่ต้องโอน">
            <div className="px-5 py-5">
              <div className="num text-[34px] leading-none font-semibold">฿{formatBaht(withdrawal.net_satang)}</div>
              <div className="mt-2 text-xs text-black/45">
                ขอถอน ฿{formatBaht(withdrawal.amount_satang)}
                {withdrawal.fee_satang > 0 && ` · หักค่าธรรมเนียม ฿${formatBaht(withdrawal.fee_satang)}`}
              </div>

              <dl className="mt-5 divide-y divide-black/[0.06] rounded-xl ring-1 ring-black/[0.06]">
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt className="text-black/45">ธนาคาร</dt>
                  <dd className="font-medium">{bankName(withdrawal.dest_bank)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt className="text-black/45">เลขบัญชี</dt>
                  <dd className="flex items-center gap-2">
                    <span className="font-mono font-medium tracking-wide">{withdrawal.dest_account_no}</span>
                    <CopyButton value={withdrawal.dest_account_no} />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt className="text-black/45">ชื่อบัญชี</dt>
                  <dd className="flex items-center gap-2">
                    <span className="font-medium">{withdrawal.dest_account_name}</span>
                    <CopyButton value={withdrawal.dest_account_name} />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <dt className="text-black/45">จำนวนเงินที่โอน</dt>
                  <dd className="flex items-center gap-2">
                    <span className="num font-semibold">฿{formatBaht(withdrawal.net_satang)}</span>
                    <CopyButton value={(withdrawal.net_satang / 100).toFixed(2)} />
                  </dd>
                </div>
              </dl>

              {open && canManage && (
                <div className="mt-5 flex justify-end">
                  <WithdrawalRowActions id={withdrawal.id} status={withdrawal.status as "pending" | "approved"} />
                </div>
              )}
              {withdrawal.reject_reason && (
                <p className="mt-4 rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
                  เหตุผล: {withdrawal.reject_reason}
                </p>
              )}
            </div>
          </Card>

          {(contributions.length > 0 ||
            (withdrawal.status === "approved" && access.merchant.pooled_payout_enabled)) && (
            <Card title="ระดมยอดจากผู้ฝาก">
              <PooledPayoutPanel
                withdrawalId={withdrawal.id}
                netSatang={Number(withdrawal.net_satang)}
                open={withdrawal.pooled_at !== null && withdrawal.status === "approved"}
                canManage={canManage && withdrawal.status === "approved"}
                enabled={access.merchant.pooled_payout_enabled}
                now={nowMs()}
                lines={contributions.map((c) => ({
                  id: c.id,
                  payer: `${c.first_name} ${c.last_name}`,
                  amountSatang: Number(c.amount_satang),
                  status: c.status,
                  createdAt: Number(c.created_at),
                  expiresAt: Number(c.expires_at),
                }))}
              />
            </Card>
          )}

          {risk && (
            <Card title="ผลตรวจสอบอัตโนมัติ">
              <div className="border-b border-black/[0.06] px-5 py-4">
                <RiskMeter level={risk.level} score={risk.score} />
              </div>
              <RiskChecks checks={risk.checks} />
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {slip && (
            <Card title="สลิปโอนเงิน">
              <div className="space-y-4 p-4">
                <PaymentSlip id="slip" data={slip} />
                <div className="flex justify-center">
                  <SaveSlipButton data={slip} />
                </div>
                <p className="text-center text-[11px] text-black/40">เก็บไว้ในระบบอัตโนมัติเมื่อกด “โอนแล้ว” ลูกค้าไม่เห็นสลิปนี้</p>
              </div>
            </Card>
          )}

          <Card title="ความคืบหน้า">
            <ol className="px-5 py-5">
              <Step done title="ลูกค้าส่งคำขอ" detail={formatDateTime(withdrawal.requested_at)} />
              <Step
                done={decided && !rejected}
                active={!decided && open}
                title={rejected ? (withdrawal.status === "cancelled" ? "ลูกค้ายกเลิก" : "ปฏิเสธคำขอ") : "ตรวจสอบและอนุมัติ"}
                detail={
                  decided
                    ? `${formatDateTime(withdrawal.decided_at!)}${withdrawal.decided_by ? ` · ${withdrawal.decided_by}` : ""}`
                    : "รอทีมงาน"
                }
              />
              {!rejected && (
                <Step
                  done={withdrawal.status === "paid"}
                  active={withdrawal.status === "approved"}
                  title="โอนเงินให้ลูกค้า"
                  detail={
                    withdrawal.paid_at
                      ? `${formatDateTime(withdrawal.paid_at)} · ${PAID_VIA_LONG[withdrawal.paid_via ?? "manual"]}`
                      : "โอนแล้วระบบจะยืนยันให้เอง หรือกด “โอนแล้ว”"
                  }
                />
              )}
              {rejected && <Step done title="คืนเครดิตให้ลูกค้าแล้ว" detail={`฿${formatBaht(withdrawal.amount_satang)}`} />}
            </ol>
          </Card>

          <Card
            title="ลูกค้า"
            action={
              <Link
                href={`${ROUTES.adminCustomers}/${withdrawal.user_id}`}
                className="text-xs text-black/50 hover:text-ink"
              >
                ดูโปรไฟล์ →
              </Link>
            }
          >
            <div className="px-5 py-4">
              <div className="font-medium">
                {withdrawal.first_name} {withdrawal.last_name}
              </div>
              {risk && (
                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  {[
                    ["ฝากสะสม", `฿${formatBaht(risk.footprint.depositSatang)}`],
                    ["ถอนสำเร็จสะสม", `฿${formatBaht(risk.footprint.withdrawnSatang)}`],
                    ["ครั้งที่ฝาก", String(risk.footprint.depositCount)],
                    ["เครดิตคงเหลือ", `฿${formatBaht(risk.footprint.balanceSatang)}`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-black/40">{label}</dt>
                      <dd className="num mt-0.5 text-sm font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            {ledger.rows.length > 0 && (
              <ul className="divide-y divide-black/[0.05] border-t border-black/[0.06]">
                {ledger.rows.map((line) => (
                  <li key={line.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs">
                    <span className="text-black/50">
                      {REASON[line.reason] ?? line.reason}
                      <span className="ml-2 text-black/30">{formatDateTime(line.created_at)}</span>
                    </span>
                    <span className={`num font-medium ${line.delta_satang > 0 ? "text-emerald-300" : "text-black/70"}`}>
                      {line.delta_satang > 0 ? "+" : "−"}฿{formatBaht(Math.abs(line.delta_satang))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
