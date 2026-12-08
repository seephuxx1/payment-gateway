import Link from "next/link";
import { ROUTES, SENDER_MATCH_BANKS } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getMoneyCheck } from "@/features/line";
import { PollerStaleWarning } from "@/features/line/components/poller-stale-warning";
import { listApiKeys } from "@/features/api-keys/services/api-key.service";
import { listReceivers } from "@/features/receivers/services/receiver.service";
import { countReviewItems } from "@/features/review";
import { countPendingWithdrawals } from "@/features/withdrawals";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import type { VolumeRange } from "../models/overview.model";
import { getLiveFeed } from "../services/live-feed.service";
import { getOverview } from "../services/overview.service";
import { CountUp } from "@/shared/ui/count-up";
import { MoneyChip } from "@/shared/ui/money-chip";
import { RingGauge } from "@/shared/ui/ring-gauge";
import { AttentionStrip } from "./attention-strip";
import { LiveFeed } from "./live-feed";
import { MoneyCheckCard } from "./money-check-card";
import { SETUP_LINKS, SetupChecklist } from "./setup-checklist";
import { VolumeChart } from "./volume-chart";

const EVENT_NOTE: Record<string, string> = {
  parse_failed: "อ่านข้อความไม่ได้",
  not_a_deposit: "ไม่ใช่เงินเข้า",
  wrong_account: "บัญชีปลายทางไม่ตรง",
  no_pending_deposit: "ไม่มีรายการรอชำระยอดนี้",
  sender_mismatch: "ผู้โอนไม่ตรงกับลูกค้า",
  ambiguous_sender: "ผู้โอนตรงกับลูกค้าหลายคน",
  sender_unknown: "ไม่พบลูกค้าที่ตรงกับผู้โอน",
};

const VALID_RANGES: VolumeRange[] = ["24h", "7d", "30d"];

function parseRange(value: string | undefined): VolumeRange {
  return VALID_RANGES.includes(value as VolumeRange) ? (value as VolumeRange) : "7d";
}

function Delta({ today, yesterday }: { today: number; yesterday: number }) {
  if (yesterday <= 0) return <span className="text-xs text-black/40">ยังไม่มีข้อมูลเมื่อวาน</span>;
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  const up = pct >= 0;
  return (
    <span className={`text-xs font-medium ${up ? "text-emerald-300" : "text-rose-300"}`}>
      {up ? "▲" : "▼"} {Math.abs(pct)}% จากเมื่อวาน
    </span>
  );
}

export async function OverviewView({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; forbidden?: string }>;
}) {
  const access = await requireAccess();
  const { merchant } = access;
  const params = await searchParams;
  const range = parseRange(params.range);
  const [data, receivers, moneyCheck, keys, reviewCount, withdrawals, feed] = await Promise.all([
    getOverview(merchant.id, range),
    listReceivers(merchant.id),
    getMoneyCheck(merchant.id),
    listApiKeys(merchant.id),
    countReviewItems(merchant.id),
    countPendingWithdrawals(merchant.id),
    getLiveFeed(merchant.id, access.can),
  ]);
  const directMode = receivers.some((receiver) => SENDER_MATCH_BANKS.includes(receiver.bank));

  const steps = [
    { label: "ตั้งบัญชีรับเงิน", hint: "บัญชีที่ลูกค้าของร้านจะโอนเข้า", href: SETUP_LINKS.receiver, done: receivers.length > 0 },
    {
      label: "เชื่อมต่อ Payment",
      hint: "ให้ระบบอ่านเงินเข้าจากแชตธนาคาร",
      href: SETUP_LINKS.line,
      done: moneyCheck.connected > 0,
    },
    {
      label: "สร้าง API key",
      optional: true,
      hint: "เฉพาะเมื่อต้องการเชื่อมเว็บของคุณผ่าน API",
      href: SETUP_LINKS.key,
      done: keys.some((key) => !key.revoked_at),
    },
  ];

  return (
    <>
      <PageTitle
        title="ภาพรวม"
        subtitle="สรุปการรับเงินและสถานะการตรวจเงินเข้าของร้าน"
        actions={
          <Link
            href={ROUTES.adminPayments}
            className="inline-flex h-10 items-center rounded-xl border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:border-black/20 hover:text-ink"
          >
            ดูธุรกรรมทั้งหมด
          </Link>
        }
      />

      {params.forbidden && (
        <div className="mb-6 rounded-2xl bg-rose-50 px-5 py-3 text-sm text-rose-900 ring-1 ring-rose-200/70">
          บทบาทของคุณยังไม่มีสิทธิ์เข้าหน้านั้น ติดต่อเจ้าของร้านเพื่อขอสิทธิ์เพิ่ม
        </div>
      )}

      <AttentionStrip
        items={[
          {
            show: access.can("review.manage") && reviewCount > 0,
            href: ROUTES.adminReview,
            text: `เงินเข้าที่รอตรวจสอบ ${reviewCount} รายการ`,
          },
          {
            show: access.can("withdrawals.manage") && withdrawals.pending + withdrawals.approved > 0,
            href: ROUTES.adminWithdrawals,
            text: `คำขอถอน ${withdrawals.pending} รอตรวจ · ${withdrawals.approved} รอโอน`,
          },
        ]}
      />

      <SetupChecklist steps={steps} />
      <PollerStaleWarning merchantId={merchant.id} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="rise lift relative col-span-2 overflow-hidden surface-hero rounded-2xl p-5 text-ink shadow-lift ring-1 ring-black/10 xl:col-span-1">
          <MoneyChip total={data.today.satang} />
          <div className="relative text-[13px] text-black/55">ยอดรับวันนี้</div>
          <div className="relative mt-3 text-[28px] font-semibold">
            <CountUp value={data.today.satang} kind="baht" prefix="฿" />
          </div>
          <div className="relative mt-1 flex flex-wrap items-center gap-x-2 text-xs text-black/45">
            <span>{data.today.count} รายการ</span>
            <Delta today={data.today.satang} yesterday={data.yesterdaySatang} />
          </div>
        </div>
        <Card className="rise lift p-5 [animation-delay:60ms]">
          <div className="text-[13px] text-black/50">ยอดรับเดือนนี้</div>
          <div className="mt-3 text-[28px] font-semibold">
            <CountUp value={data.month.satang} kind="baht" prefix="฿" />
          </div>
          <div className="mt-1 text-xs text-black/35">{data.month.count} รายการ</div>
        </Card>
        <Card className="rise lift p-5 [animation-delay:120ms]">
          <div className="text-[13px] text-black/50">จับคู่อัตโนมัติ</div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="text-[28px] font-semibold">
              {data.autoMatchRate === null ? "—" : <CountUp value={data.autoMatchRate} suffix="%" />}
            </div>
            {data.autoMatchRate !== null && <RingGauge percent={data.autoMatchRate} size={44} />}
          </div>
          <div className="mt-1 text-xs text-black/35">เงินเข้า 30 วันล่าสุด</div>
        </Card>
        <Card className="rise lift col-span-2 p-5 [animation-delay:180ms] xl:col-span-1">
          <div className="text-[13px] text-black/50">ลูกค้า · เครดิตรวม</div>
          <div className="mt-3 text-[28px] font-semibold">
            <CountUp value={data.customers} />
          </div>
          <div className="mt-1 text-xs text-black/35">เครดิตคงเหลือ ฿{formatBaht(data.totalBalanceSatang)}</div>
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="rise [animation-delay:240ms]">
          <VolumeChart volume={data.volume} />
        </Card>
        <div className="rise flex [animation-delay:300ms] [&>*]:flex-1">
          <MoneyCheckCard check={moneyCheck} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card
          title="ความเคลื่อนไหวล่าสุด"
          action={
            <span className="flex items-center gap-2 text-[11px] font-medium text-emerald-300">
              <span className="radar radar-ok" aria-hidden>
                <i />
                <i />
                <b />
              </span>
              สด
            </span>
          }
          className="rise [animation-delay:360ms]"
        >
          <LiveFeed initial={feed} serverNow={data.now} />
        </Card>

        <Card title="รอตรวจสอบ">
          {data.attentionEvents.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <div className="text-sm font-medium">ไม่มีรายการค้าง</div>
              <p className="mt-1 text-xs text-black/40">เงินเข้าทุกรายการถูกจับคู่เรียบร้อย</p>
            </div>
          ) : (
            <ul className="divide-y divide-black/[0.05]">
              {data.attentionEvents.map((event) => (
                <li key={event.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="num text-sm font-semibold">฿{formatBaht(event.amount_satang)}</span>
                    <span className="text-xs text-black/40">{formatDateTime(event.received_at)}</span>
                  </div>
                  <div className="mt-1.5">
                    <Badge tone="amber">
                      {(directMode && event.note === "no_pending_deposit"
                        ? "ข้อความไม่มีข้อมูลผู้โอน"
                        : EVENT_NOTE[event.note ?? ""]) ?? "จับคู่ไม่ได้"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed break-words text-black/40" title={event.raw_text}>
                    {event.raw_text}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
