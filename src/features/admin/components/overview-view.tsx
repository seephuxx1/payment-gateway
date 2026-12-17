import Link from "next/link";
import { ROUTES, SENDER_MATCH_BANKS } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { getMoneyCheck } from "@/features/line";
import { PollerStaleWarning } from "@/features/line/components/poller-stale-warning";
import { listApiKeys } from "@/features/api-keys/services/api-key.service";
import { listReceivers } from "@/features/receivers/services/receiver.service";
import { countReviewItems } from "@/features/review";
import { countPendingWithdrawals } from "@/features/withdrawals";
import { Icon, type IconName } from "@/shared/ui/icons";
import { Badge, Card } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import type { VolumeRange } from "../models/overview.model";
import { getLiveFeed } from "../services/live-feed.service";
import { getOverview } from "../services/overview.service";
import { CountUp } from "@/shared/ui/count-up";
import { MoneyChip } from "@/shared/ui/money-chip";
import { RingGauge } from "@/shared/ui/ring-gauge";
import { HourBars } from "./hour-bars";
import { LiveFeed } from "./live-feed";
import { MoneyCheckCard } from "./money-check-card";
import { SETUP_LINKS, SetupChecklist } from "./setup-checklist";
import { TaskTiles, type TaskTile } from "./task-tiles";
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
  if (yesterday <= 0) return <span className="text-xs text-black/40">เมื่อวานยังไม่มียอด</span>;
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  const up = pct >= 0;
  return (
    <span
      className={`num inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
        up ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20" : "bg-rose-50 text-rose-700 ring-rose-600/20"
      }`}
    >
      {up ? "▲" : "▼"} {Math.abs(pct)}% จากเมื่อวาน
    </span>
  );
}

const RADAR = { green: "radar-ok", amber: "radar-warn", rose: "radar-bad", slate: "radar-off" } as const;

function StatTile({
  label,
  icon,
  children,
  hint,
  delay,
  aside,
}: {
  label: string;
  icon: IconName;
  children: React.ReactNode;
  hint: React.ReactNode;
  delay: number;
  aside?: React.ReactNode;
}) {
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="rise lift flex min-w-0 flex-col justify-between rounded-3xl bg-white p-4 shadow-soft ring-1 ring-black/10 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 text-xs text-black/50 sm:text-[13px]">
        <span className="truncate">{label}</span>
        <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] text-black/55 sm:flex">
          <Icon name={icon} className="h-4 w-4" />
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[19px] leading-none font-semibold tracking-tight sm:text-[26px]">
            {children}
          </div>
          <div className="mt-2 truncate text-[11px] text-black/40 sm:text-xs">{hint}</div>
        </div>
        {aside}
      </div>
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="min-w-0 px-2.5 first:pl-0 last:pr-0 sm:px-4">
      <dt className="truncate text-[11px] text-black/45">{label}</dt>
      <dd className={`num mt-1 truncate text-sm font-semibold sm:text-base ${tone ?? ""}`}>{value}</dd>
    </div>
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

  const net = data.today.satang - data.withdrawnToday.satang;
  const dateText = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(data.now);

  const tasks: TaskTile[] = [
    access.can("review.manage") && {
      key: "review",
      label: "เงินเข้ารอตรวจสอบ",
      hint: "ระบบจับคู่เองไม่ได้ กดเพื่อเลือกลูกค้า",
      value: reviewCount,
      href: ROUTES.adminReview,
    },
    access.can("withdrawals.read") && {
      key: "w-pending",
      label: "คำขอถอนรอตรวจ",
      hint: "รอทีมงานตรวจและอนุมัติ",
      value: withdrawals.pending,
      href: `${ROUTES.adminWithdrawals}?status=pending`,
    },
    access.can("withdrawals.read") && {
      key: "w-approved",
      label: "อนุมัติแล้วรอโอน",
      hint: "โอนแล้วกด “โอนแล้ว” ให้ครบ",
      value: withdrawals.approved,
      href: `${ROUTES.adminWithdrawals}?status=approved`,
    },
    access.can("payments.read") && {
      key: "pending",
      label: "รายการฝากรอชำระ",
      hint: "ลูกค้ากำลังโอน ระบบจับคู่ให้เอง",
      value: data.pending,
      href: `${ROUTES.adminPayments}?status=pending`,
    },
  ].filter((tile): tile is TaskTile => Boolean(tile));

  const actions = [
    access.can("payments.manage") && { href: `${ROUTES.adminPayments}/slip`, label: "เติมเครดิตจากสลิป", primary: true },
    access.can("wallet.read") && { href: ROUTES.adminReports, label: "รายงาน", primary: false },
    access.can("payments.read") && { href: ROUTES.adminPayments, label: "ธุรกรรมทั้งหมด", primary: false },
  ].filter((action): action is { href: string; label: string; primary: boolean } => Boolean(action));

  return (
    <>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-black/45">
            <span className={`radar ${RADAR[moneyCheck.tone]}`} aria-hidden>
              <i />
              <i />
              <b />
            </span>
            <span className="font-medium text-black/60">{moneyCheck.label}</span>
            <span aria-hidden>·</span>
            <span>{dateText}</span>
          </div>
          <h1 className="mt-2 text-[28px] leading-tight font-bold tracking-tight sm:text-[32px]">ภาพรวม</h1>
        </div>
        {actions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className={`inline-flex h-10 items-center rounded-xl px-4 text-sm font-medium transition ${
                  action.primary
                    ? "bg-ink text-white hover:opacity-90"
                    : "bg-white text-black/70 ring-1 ring-black/10 hover:text-ink hover:ring-black/20"
                }`}
              >
                {action.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      {params.forbidden && (
        <div className="mb-6 rounded-2xl bg-rose-50 px-5 py-3 text-sm text-rose-900 ring-1 ring-rose-200/70">
          บทบาทของคุณยังไม่มีสิทธิ์เข้าหน้านั้น ติดต่อเจ้าของร้านเพื่อขอสิทธิ์เพิ่ม
        </div>
      )}

      <SetupChecklist steps={steps} />
      <PollerStaleWarning merchantId={merchant.id} />

      <div className="mb-6 grid gap-4 xl:grid-cols-12">
        <section className="rise relative overflow-hidden rounded-3xl bg-white p-6 shadow-lift ring-1 ring-black/10 sm:p-7 xl:col-span-7">
          <MoneyChip total={data.today.satang} />
          <div className="text-[13px] font-medium text-black/55">ยอดรับวันนี้</div>
          <div className="mt-3 text-[44px] leading-none font-semibold tracking-tight sm:text-[56px]">
            <CountUp value={data.today.satang} kind="baht" prefix="฿" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Delta today={data.today.satang} yesterday={data.yesterdaySatang} />
            <span className="text-xs text-black/45">{data.today.count} รายการ</span>
          </div>

          <div className="mt-7">
            <HourBars points={data.hourly} />
          </div>

          <dl className="mt-6 grid grid-cols-3 divide-x divide-black/[0.07] border-t border-black/[0.07] pt-5">
            <Mini
              label={`ถอนวันนี้ (${data.withdrawnToday.count})`}
              value={`฿${formatBaht(data.withdrawnToday.satang)}`}
            />
            <Mini
              label="สุทธิวันนี้"
              value={`${net < 0 ? "-" : ""}฿${formatBaht(Math.abs(net))}`}
              tone={net < 0 ? "text-rose-600" : "text-emerald-600"}
            />
            <Mini label="รอลูกค้าโอน" value={`${data.pending} รายการ`} />
          </dl>
        </section>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-5">
          <StatTile label="ยอดรับเดือนนี้" icon="chart" delay={60} hint={`${data.month.count} รายการ`}>
            <CountUp value={data.month.satang} kind="baht" prefix="฿" />
          </StatTile>
          <StatTile
            label="จับคู่อัตโนมัติ"
            icon="review"
            delay={110}
            hint="เงินเข้า 30 วันล่าสุด"
            aside={
              data.autoMatchRate !== null && (
                <span className="hidden sm:block">
                  <RingGauge percent={data.autoMatchRate} size={46} />
                </span>
              )
            }
          >
            {data.autoMatchRate === null ? "—" : <CountUp value={data.autoMatchRate} suffix="%" />}
          </StatTile>
          <StatTile label="ลูกค้าทั้งหมด" icon="customers" delay={160} hint="บัญชีที่สมัครกับร้าน">
            <CountUp value={data.customers} />
          </StatTile>
          <StatTile label="เครดิตลูกค้าคงค้าง" icon="wallet" delay={210} hint="ยอดที่ร้านต้องรองรับการถอน">
            <CountUp value={data.totalBalanceSatang} kind="baht" prefix="฿" />
          </StatTile>
        </div>
      </div>

      {tasks.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-sm font-semibold text-black/70">งานที่ต้องทำ</h2>
          <TaskTiles tiles={tasks} />
        </section>
      )}

      <div className="mb-6 grid gap-6 xl:grid-cols-12">
        <Card className="rise [animation-delay:240ms] xl:col-span-8">
          <VolumeChart volume={data.volume} />
        </Card>
        <div className="rise flex [animation-delay:300ms] xl:col-span-4 [&>*]:flex-1">
          <MoneyCheckCard check={moneyCheck} />
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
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
          className="rise [animation-delay:360ms] xl:col-span-8"
        >
          <LiveFeed initial={feed} serverNow={data.now} />
        </Card>

        <Card title="เงินเข้าที่จับคู่ไม่ได้" className="xl:col-span-4">
          {data.attentionEvents.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
                <Icon name="check" className="h-5 w-5" strokeWidth={2.5} />
              </span>
              <div className="mt-3 text-sm font-medium">ไม่มีรายการค้าง</div>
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
          {data.attentionEvents.length > 0 && access.can("review.manage") && (
            <div className="border-t border-black/[0.06] px-5 py-3">
              <Link
                href={ROUTES.adminReview}
                className="text-xs font-medium text-black/55 underline underline-offset-4 hover:text-ink"
              >
                ไปที่คิวตรวจสอบ
              </Link>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
