import Link from "next/link";
import { notFound } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { listDeliveries } from "@/features/webhooks";
import { DeliveryList } from "./delivery-list";
import { DepositActions } from "./deposit-actions";
import { bankName } from "@/features/banks";
import { DepositStatusBadge } from "@/features/deposits/components/status-badge";
import { displayStatus, matchMethodLabel, referenceOf } from "@/features/deposits/constants/deposit-display";
import { Icon } from "@/shared/ui/icons";
import { Card } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { PaymentSlip } from "@/features/slips/components/payment-slip";
import { SlipIssueControls } from "@/features/slips/components/slip-issue-controls";
import { getStaffSlip } from "@/features/slips/services/slip.service";
import { SaveSlipButton } from "@/features/slips/components/save-slip-button";
import { getPaymentDetail } from "../services/payment.service";

interface TimelineStep {
  title: string;
  detail?: string;
  at?: number | null;
  tone: "done" | "pending" | "failed" | "muted";
}

const DOT = {
  done: "bg-emerald-500 ring-emerald-100",
  pending: "bg-amber-400 ring-amber-100",
  failed: "bg-rose-500 ring-rose-100",
  muted: "bg-black/20 ring-black/5",
} as const;

export async function PaymentDetailView({ id }: { id: number }) {
  const access = await requireAccess("payments.read");
  const { merchant } = access;
  const [detail, deliveries] = await Promise.all([
    getPaymentDetail(merchant.id, id),
    listDeliveries(merchant.id, { refType: "deposit", refId: id, limit: 10 }),
  ]);
  if (!detail) notFound();

  const { deposit, customer, event, ledgerSatang, now } = detail;
  const status = displayStatus(deposit, now);
  const staffSlip = status === "paid" ? await getStaffSlip(merchant.id, deposit.id) : null;

  const steps: TimelineStep[] = [
    {
      title: "สร้างรายการฝาก",
      detail: `ยอดที่ขอ ฿${formatBaht(deposit.base_satang)}`,
      at: deposit.created_at,
      tone: "done",
    },
  ];
  if (status === "paid") {
    steps.push({
      title: "ได้รับเงินและจับคู่สำเร็จ",
      detail: event?.raw_text,
      at: deposit.paid_at,
      tone: "done",
    });
    steps.push({
      title: "เติมเครดิตให้ลูกค้า",
      detail: ledgerSatang === null ? undefined : `+฿${formatBaht(ledgerSatang)} เข้ากระเป๋าลูกค้า`,
      at: deposit.paid_at,
      tone: "done",
    });
  } else if (status === "pending") {
    steps.push({ title: "รอรับเงิน", detail: `หมดอายุ ${formatDateTime(deposit.expires_at)}`, tone: "pending" });
  } else if (status === "expired") {
    steps.push({ title: "หมดอายุโดยไม่มีเงินเข้า", at: deposit.expires_at, tone: "muted" });
  } else {
    steps.push({ title: "ยกเลิกรายการ", tone: "muted" });
  }
  if (deliveries.length > 0) {
    const last = deliveries[0];
    steps.push({
      title: "แจ้งเว็บของร้านทาง webhook",
      detail: `${deliveries.length} รายการ · ล่าสุด ${last.state === "sent" ? "ส่งสำเร็จ" : last.state === "failed" ? "ส่งไม่สำเร็จ" : "รอส่ง/ลองใหม่"}`,
      tone: last.state === "sent" ? "done" : last.state === "failed" ? "failed" : "muted",
    });
  }

  return (
    <>
      <Link
        href={ROUTES.adminPayments}
        className="mb-5 inline-flex items-center gap-1 text-sm text-black/50 transition hover:text-ink"
      >
        <Icon name="chevronLeft" className="h-4 w-4" />
        ธุรกรรมทั้งหมด
      </Link>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-[22px] font-semibold tracking-tight">{referenceOf(deposit.id)}</h1>
            <DepositStatusBadge deposit={deposit} now={now} />
          </div>
          <p className="mt-1.5 text-sm text-black/45">สร้างเมื่อ {formatDateTime(deposit.created_at)}</p>
        </div>
        <div className="text-right">
          <div className="text-xs text-black/45">{status === "paid" ? "ยอดที่ได้รับ" : "ยอดที่ต้องโอน"}</div>
          <div className="num text-[32px] leading-tight font-semibold">฿{formatBaht(deposit.amount_satang)}</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="ลำดับเหตุการณ์">
          <ol className="px-5 py-5">
            {steps.map((step, index) => (
              <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
                {index < steps.length - 1 && (
                  <span aria-hidden className="absolute top-4 bottom-0 left-[7px] w-px bg-black/10" />
                )}
                <span className={`relative mt-1 h-3.5 w-3.5 shrink-0 rounded-full ring-4 ${DOT[step.tone]}`} />
                <div className="min-w-0">
                  <div className="text-sm font-medium">{step.title}</div>
                  {step.at ? <div className="mt-0.5 text-xs text-black/40">{formatDateTime(step.at)}</div> : null}
                  {step.detail && (
                    <div className="mt-1.5 text-xs leading-relaxed break-words text-black/55">{step.detail}</div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-6">
          <Card title="ลูกค้า">
            <dl className="divide-y divide-black/[0.05] px-5 text-sm">
              <Row label="ชื่อ" value={`${customer.first_name} ${customer.last_name}`} />
              <Row label="ชื่อผู้ใช้" value={customer.username ? `@${customer.username}` : "—"} />
              <Row label="บัญชีของลูกค้า" value={`${bankName(customer.bank)} •••• ${customer.account_no.slice(-4)}`} />
              <Row label="เครดิตคงเหลือ" value={`฿${formatBaht(customer.balance_satang)}`} />
            </dl>
          </Card>

          {staffSlip && staffSlip.mode !== "off" && (
            <Card
              title="สลิป"
              action={
                staffSlip.visibleToCustomer ? (
                  <Link
                    href={`/slip/${staffSlip.slip.token}`}
                    target="_blank"
                    className="text-xs text-black/50 hover:text-ink"
                  >
                    ลิงก์ให้ลูกค้า ↗
                  </Link>
                ) : undefined
              }
            >
              <div className="space-y-4 p-4">
                {staffSlip.mode === "manual" && (
                  <p className="rounded-xl bg-black/[0.04] px-3.5 py-2.5 text-center text-xs text-black/55">
                    {staffSlip.visibleToCustomer
                      ? `ออกให้ลูกค้าแล้ว เมื่อ ${formatDateTime(staffSlip.issuedAt ?? now)}`
                      : "โหมดสร้างเอง: ลูกค้ายังไม่เห็นสลิปนี้ จนกว่าจะกดออกสลิป"}
                  </p>
                )}
                <PaymentSlip id="slip-print" data={staffSlip.slip} />
                <div className="flex flex-wrap justify-center gap-2">
                  <SaveSlipButton data={staffSlip.slip} />
                </div>
                {staffSlip.mode === "manual" && access.can("payments.manage") && (
                  <SlipIssueControls depositId={deposit.id} issued={staffSlip.visibleToCustomer} />
                )}
              </div>
            </Card>
          )}

          {access.can("payments.manage") && status !== "paid" && status !== "cancelled" && (
            <Card title="จัดการรายการ">
              <DepositActions
                id={deposit.id}
                amountText={formatBaht(deposit.amount_satang)}
                canConfirm={status === "pending" || status === "expired"}
              />
            </Card>
          )}

          <Card title="รายละเอียด">
            <dl className="divide-y divide-black/[0.05] px-5 text-sm">
              <Row label="วิธีจับคู่" value={matchMethodLabel(deposit.match_key)} />
              <Row label="อ้างอิงของร้าน" value={deposit.external_ref ?? "—"} mono />
              <Row label="ชำระเมื่อ" value={deposit.paid_at ? formatDateTime(deposit.paid_at) : "—"} />
              <Row label="หมดอายุ" value={formatDateTime(deposit.expires_at)} />
              {deposit.callback_url && <Row label="Webhook" value={deposit.callback_url} mono />}
            </dl>
          </Card>

          {deliveries.length > 0 && (
            <Card title="Webhook ที่ส่ง">
              <DeliveryList
                depositId={deposit.id}
                canRetry={access.can("webhooks.manage")}
                items={deliveries.map((d) => ({
                  id: d.id,
                  event: d.event,
                  url: d.url,
                  state: d.state,
                  attempts: d.attempts,
                  lastStatus: d.last_status,
                  lastError: d.last_error,
                  createdAt: d.created_at,
                }))}
              />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-black/45">{label}</dt>
      <dd className={`min-w-0 text-right font-medium break-all ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
    </div>
  );
}
