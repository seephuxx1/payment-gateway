import Link from "next/link";
import type { ReactNode } from "react";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { WITHDRAWAL_STATUS_LABEL } from "@/features/withdrawals/constants/withdrawal-display";
import { Card, PageTitle } from "@/shared/ui/panel";
import { nowMs } from "@/shared/utils/clock";
import { formatBaht } from "@/shared/utils/money";
import type { Breakdown, PeriodTotals, PersonRow, RangeKey, Report } from "../models/report.model";
import { estimatedProfit, getReport, netCash, parseRange } from "../services/report.service";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "วันนี้" },
  { key: "yesterday", label: "เมื่อวาน" },
  { key: "7d", label: "7 วัน" },
  { key: "30d", label: "30 วัน" },
  { key: "month", label: "เดือนนี้" },
  { key: "lastmonth", label: "เดือนก่อน" },
];

const POSITIVE = "text-emerald-700";
const NEGATIVE = "text-rose-700";

/** ฿1,234.00, with the minus sign in front of the baht sign. */
function baht(satang: number): string {
  return `${satang < 0 ? "-" : ""}฿${formatBaht(Math.abs(satang))}`;
}

function signedBaht(satang: number): string {
  return `${satang > 0 ? "+" : ""}${baht(satang)}`;
}

function Delta({ now, before }: { now: number; before: number }) {
  if (before === 0 && now === 0) return <span className="text-black/30">เท่ากับช่วงก่อน</span>;
  if (before === 0) return <span className="text-black/40">ช่วงก่อนไม่มียอด</span>;
  const percent = Math.round(((now - before) / Math.abs(before)) * 100);
  if (percent === 0) return <span className="text-black/40">เท่ากับช่วงก่อน</span>;
  return (
    <span className={percent > 0 ? POSITIVE : NEGATIVE}>
      {percent > 0 ? "▲" : "▼"} {Math.abs(percent)}% จากช่วงก่อน
    </span>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint: ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="rise lift rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/[0.06]">
      <div className="text-xs text-black/45">{label}</div>
      <div
        className={`num mt-1.5 text-2xl font-semibold ${tone === "good" ? POSITIVE : tone === "bad" ? NEGATIVE : ""}`}
      >
        {value}
      </div>
      <div className="mt-1 text-[11px] text-black/40">{hint}</div>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-black/40">{children}</p>;
}

function BreakdownList({ rows, empty }: { rows: Breakdown[]; empty: string }) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const total = rows.reduce((sum, r) => sum + r.amount, 0) || 1;
  return (
    <ul className="divide-y divide-black/[0.05]">
      {rows.map((row) => (
        <li key={row.label} className="px-5 py-3 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span>{row.label}</span>
            <span className="num font-medium">{baht(row.amount)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.06]" aria-hidden>
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(row.amount / total) * 100}%` }} />
            </div>
            <span className="num w-24 shrink-0 text-right text-[11px] text-black/40">
              {row.count} รายการ · {Math.round((row.amount / total) * 100)}%
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PeopleList({ rows, empty, unit }: { rows: PersonRow[]; empty: string; unit: string }) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ol className="divide-y divide-black/[0.05]">
      {rows.map((row, index) => (
        <li key={row.userId} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
          <span className="flex min-w-0 items-center gap-3">
            <span className="num w-5 shrink-0 text-xs text-black/30">{index + 1}</span>
            <Link href={`${ROUTES.adminCustomers}/${row.userId}`} className="truncate hover:underline">
              {row.name}
            </Link>
          </span>
          <span className="shrink-0 text-right">
            <span className="num font-medium">{baht(row.amount)}</span>
            <span className="block text-[11px] text-black/40">
              {row.count} {unit}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function Rows({ rows }: { rows: { label: string; value: ReactNode; hint?: string }[] }) {
  return (
    <dl className="divide-y divide-black/[0.05] text-sm">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
          <dt className="text-black/50">
            {row.label}
            {row.hint && <span className="block text-[11px] text-black/35">{row.hint}</span>}
          </dt>
          <dd className="num text-right font-medium">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const minutesText = (value: number | null) =>
  value === null ? "—" : value >= 60 ? `${Math.round(value / 6) / 10} ชม.` : `${value} นาที`;

function ProfitTable({ t }: { t: PeriodTotals }) {
  const profit = estimatedProfit(t);
  const lines = [
    { label: "ค่าธรรมเนียมถอนที่ร้านเก็บ", value: t.withdrawalFees, sign: 1 },
    { label: "เครดิตที่ร้านหักออกจากลูกค้า", value: t.creditRemoved, sign: 1, hint: "ปรับยอดลด (เช่น ใช้บริการ)" },
    { label: "เครดิตที่ร้านเพิ่มให้ลูกค้า", value: t.creditGiven, sign: -1, hint: "ปรับยอดเพิ่ม (เช่น โบนัส แก้ไข)" },
    { label: "ค่าบริการแพลตฟอร์ม", value: t.platformFees, sign: -1, hint: "หักจากรายการฝากที่สำเร็จ" },
  ];
  return (
    <>
      <dl className="divide-y divide-black/[0.05] text-sm">
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-4 px-5 py-2.5">
            <dt className="text-black/60">
              {line.label}
              {line.hint && <span className="block text-[11px] text-black/35">{line.hint}</span>}
            </dt>
            <dd
              className={`num font-medium ${line.value === 0 ? "text-black/35" : line.sign > 0 ? POSITIVE : NEGATIVE}`}
            >
              {line.value === 0 ? baht(0) : signedBaht(line.sign * line.value)}
            </dd>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-4 bg-black/[0.03] px-5 py-3">
          <dt className="font-semibold">กำไรโดยประมาณ</dt>
          <dd className={`num text-lg font-semibold ${profit >= 0 ? POSITIVE : NEGATIVE}`}>{baht(profit)}</dd>
        </div>
      </dl>
      <p className="px-5 py-3 text-xs leading-relaxed text-black/40">
        คำนวณจากข้อมูลในระบบเท่านั้น ยอดฝากไม่นับเป็นกำไรเพราะเป็นเครดิตที่ลูกค้ายังเป็นเจ้าของ จะเป็นรายได้เมื่อร้านหักเครดิตออก
        ถ้าร้านไม่ได้หักเครดิตผ่านการปรับยอด ให้ดูเฉพาะค่าธรรมเนียมเป็นรายได้
      </p>
    </>
  );
}

function DailyTable({ report }: { report: Report }) {
  const days = [...report.days].reverse();
  const max = Math.max(1, ...report.days.map((d) => Math.max(d.deposits, d.withdrawalsNet)));
  const t = report.totals;
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="sticky top-0 z-10 bg-white">
          <tr className="border-b border-black/[0.06] text-xs text-black/45">
            <th className="px-5 py-3 font-medium">วันที่</th>
            <th className="px-3 py-3 text-right font-medium">ฝาก</th>
            <th className="px-3 py-3 text-right font-medium">ถอน (โอนจริง)</th>
            <th className="w-40 px-3 py-3 font-medium">ฝาก / ถอน</th>
            <th className="px-3 py-3 text-right font-medium">เงินสดสุทธิ</th>
            <th className="px-3 py-3 text-right font-medium">ค่าธรรมเนียม</th>
            <th className="px-5 py-3 text-right font-medium">กำไรโดยประมาณ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-black/[0.05]">
          {days.map((d) => {
            const cash = netCash(d);
            const profit = estimatedProfit(d);
            return (
              <tr key={d.day} className="align-middle">
                <td className="px-5 py-2.5 font-mono text-xs">{d.day}</td>
                <td className="num px-3 py-2.5 text-right">
                  {baht(d.deposits)}
                  <span className="block text-[11px] text-black/35">{d.depositCount} รายการ</span>
                </td>
                <td className="num px-3 py-2.5 text-right">
                  {baht(d.withdrawalsNet)}
                  <span className="block text-[11px] text-black/35">{d.withdrawalCount} รายการ</span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="space-y-1" aria-hidden>
                    <div
                      className="h-1.5 rounded-full bg-emerald-500"
                      style={{ width: `${(d.deposits / max) * 100}%` }}
                    />
                    <div
                      className="h-1.5 rounded-full bg-amber-500"
                      style={{ width: `${(d.withdrawalsNet / max) * 100}%` }}
                    />
                  </div>
                </td>
                <td className={`num px-3 py-2.5 text-right ${cash < 0 ? NEGATIVE : ""}`}>{baht(cash)}</td>
                <td className="num px-3 py-2.5 text-right text-black/60">{baht(d.withdrawalFees)}</td>
                <td className={`num px-5 py-2.5 text-right font-medium ${profit < 0 ? NEGATIVE : ""}`}>
                  {baht(profit)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="sticky bottom-0 bg-white">
          <tr className="border-t border-black/[0.1] font-semibold">
            <td className="px-5 py-3">รวม</td>
            <td className="num px-3 py-3 text-right">{baht(t.deposits)}</td>
            <td className="num px-3 py-3 text-right">{baht(t.withdrawalsNet)}</td>
            <td />
            <td className="num px-3 py-3 text-right">{baht(netCash(t))}</td>
            <td className="num px-3 py-3 text-right">{baht(t.withdrawalFees)}</td>
            <td className="num px-5 py-3 text-right">{baht(estimatedProfit(t))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function HourChart({ hours }: { hours: Report["deposits"]["byHour"] }) {
  const max = Math.max(1, ...hours.map((h) => h.amount));
  const peak = hours.reduce((best, h) => (h.amount > best.amount ? h : best), hours[0]);
  return (
    <div className="px-5 py-4">
      <div className="flex h-28 items-end gap-1" role="img" aria-label="ยอดฝากแยกตามชั่วโมง">
        {hours.map((h) => (
          <div
            key={h.hour}
            title={`${String(h.hour).padStart(2, "0")}:00  ${baht(h.amount)} · ${h.count} รายการ`}
            className="flex h-full flex-1 items-end"
          >
            <div
              className={`w-full rounded-t ${h.amount > 0 ? "bg-emerald-500" : "bg-black/[0.06]"}`}
              style={{ height: `${Math.max(4, (h.amount / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1 text-[10px] text-black/35">
        {hours.map((h) => (
          <span key={h.hour} className="flex-1 text-center">
            {h.hour % 3 === 0 ? String(h.hour).padStart(2, "0") : ""}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-black/45">
        {peak.amount > 0
          ? `ช่วงที่ฝากมากที่สุด ${String(peak.hour).padStart(2, "0")}:00–${String(peak.hour + 1).padStart(2, "0")}:00 (${baht(peak.amount)})`
          : "ยังไม่มีรายการฝากในช่วงนี้"}
      </p>
    </div>
  );
}

export async function ReportsView({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAccess("wallet.read");
  const raw = await searchParams;
  const now = nowMs();
  const range = parseRange(raw, now);
  const report = await getReport(access.merchant.id, range, now);
  const t = report.totals;
  const before = report.previous;
  const profit = estimatedProfit(t);
  const cash = netCash(t);
  const d = report.deposits;
  const w = report.withdrawals;
  const decided = d.paid + d.expired + d.cancelled;
  const successRate = decided === 0 ? null : Math.round((d.paid / decided) * 100);
  const exportQuery = new URLSearchParams(
    Object.entries(raw).flatMap(([k, v]) =>
      typeof v === "string" && ["range", "from", "to"].includes(k) ? [[k, v]] : [],
    ),
  );
  const field = "h-9 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-black/40";
  const iso = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date(ms));

  return (
    <>
      <PageTitle
        title="รายงาน"
        subtitle={`ช่วง ${range.label} · ${report.days.length} วัน`}
        actions={
          <Link
            href={`${ROUTES.adminReports}/export?${exportQuery}`}
            prefetch={false}
            className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3.5 text-sm text-black/70 hover:text-ink"
          >
            ส่งออก CSV
          </Link>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-black/[0.05] p-0.5 text-xs font-medium">
          {RANGES.map((item) => (
            <Link
              key={item.key}
              href={`${ROUTES.adminReports}?range=${item.key}`}
              aria-current={range.key === item.key ? "true" : undefined}
              className={`shrink-0 rounded-full px-3.5 py-1.5 whitespace-nowrap transition ${
                range.key === item.key ? "bg-white text-ink shadow-sm" : "text-black/50 hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>
        <form method="get" className="flex flex-wrap items-center gap-2 text-sm text-black/50">
          <input type="hidden" name="range" value="custom" />
          <input type="date" name="from" defaultValue={iso(range.from)} className={field} aria-label="ตั้งแต่วันที่" />
          <span>ถึง</span>
          <input type="date" name="to" defaultValue={iso(range.to - 1)} className={field} aria-label="ถึงวันที่" />
          <button type="submit" className="h-9 rounded-xl bg-ink px-4 text-sm font-medium text-white hover:opacity-85">
            ดู
          </button>
        </form>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="ยอดฝาก"
          value={baht(t.deposits)}
          hint={
            <>
              {t.depositCount} รายการ · <Delta now={t.deposits} before={before.deposits} />
            </>
          }
        />
        <Stat
          label="ยอดถอน (โอนจริง)"
          value={baht(t.withdrawalsNet)}
          hint={
            <>
              {t.withdrawalCount} รายการ · ขอถอนรวม {baht(t.withdrawalsGross)}
            </>
          }
        />
        <Stat
          label="เงินสดสุทธิ (ฝาก − ถอน)"
          value={baht(cash)}
          tone={cash < 0 ? "bad" : undefined}
          hint={<Delta now={cash} before={netCash(before)} />}
        />
        <Stat
          label="กำไรโดยประมาณ"
          value={baht(profit)}
          tone={profit < 0 ? "bad" : profit > 0 ? "good" : undefined}
          hint={<Delta now={profit} before={estimatedProfit(before)} />}
        />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="ค่าธรรมเนียมถอนที่เก็บได้"
          value={baht(t.withdrawalFees)}
          hint={<Delta now={t.withdrawalFees} before={before.withdrawalFees} />}
        />
        <Stat label="ค่าบริการแพลตฟอร์ม" value={baht(t.platformFees)} hint="หักจากยอดฝากที่สำเร็จ" />
        <Stat
          label="เครดิตลูกค้าคงค้าง (ตอนนี้)"
          value={baht(report.now.liabilitySatang)}
          hint={`${report.now.customers} ลูกค้า · ร้านเป็นหนี้ลูกค้าก้อนนี้`}
        />
        <Stat
          label="ถอนรอดำเนินการ (ตอนนี้)"
          value={baht(report.now.openWithdrawalsSatang)}
          hint={
            report.now.openWithdrawals > 0 ? (
              <Link href={ROUTES.adminWithdrawals} className="underline underline-offset-2">
                {report.now.openWithdrawals} รายการ ไปดู
              </Link>
            ) : (
              "ไม่มีรายการค้าง"
            )
          }
        />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="กำไรมาจากไหน">
          <ProfitTable t={t} />
        </Card>
        <Card title="เงินสดและเครดิต">
          <Rows
            rows={[
              { label: "เงินเข้าจากการฝาก", value: baht(t.deposits) },
              { label: "เงินออกให้ลูกค้า (โอนจริง)", value: `-${baht(t.withdrawalsNet).replace("-", "")}` },
              { label: "เงินสดสุทธิ", value: <span className={cash < 0 ? NEGATIVE : ""}>{baht(cash)}</span> },
              { label: "ลูกค้าใหม่", value: `${report.customers.newCustomers} คน` },
              { label: "ลูกค้าที่ฝากในช่วงนี้", value: `${report.customers.activeDepositors} คน` },
              {
                label: "เงินเข้าที่จับคู่ไม่ได้",
                value:
                  report.now.unmatchedCount === 0
                    ? "ไม่มี"
                    : `${report.now.unmatchedCount} รายการ · ${baht(report.now.unmatchedSatang)}`,
                hint: report.now.unmatchedCount === 0 ? undefined : "ตรวจที่คิวตรวจสอบ",
              },
            ]}
          />
        </Card>
      </div>

      <Card title="รายวัน" className="mb-6">
        <DailyTable report={report} />
      </Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card title="รายการฝาก">
          <Rows
            rows={[
              { label: "สร้างรายการ", value: `${d.created} รายการ` },
              {
                label: "สำเร็จ",
                value: `${d.paid} รายการ${successRate === null ? "" : ` (${successRate}%)`}`,
                hint: "ไม่นับการโอนตรงจากบัญชีลูกค้า",
              },
              { label: "หมดอายุ / ยกเลิก", value: `${d.expired} / ${d.cancelled}` },
              { label: "ยอดเฉลี่ยต่อรายการ", value: baht(d.avgSatang) },
              { label: "ยอดสูงสุด", value: baht(d.maxSatang) },
              { label: "เวลาเฉลี่ยจากสร้างถึงเงินเข้า", value: minutesText(d.avgMinutesToPay) },
            ]}
          />
        </Card>
        <Card title="คำขอถอน">
          <Rows
            rows={[
              { label: "ขอถอนทั้งหมด", value: `${w.requested} รายการ · ${baht(w.requestedSatang)}` },
              ...w.byStatus.map((s) => ({
                label: WITHDRAWAL_STATUS_LABEL[s.status as keyof typeof WITHDRAWAL_STATUS_LABEL] ?? s.status,
                value: `${s.count} รายการ · ${baht(s.amount)}`,
              })),
              { label: "ยืนยันอัตโนมัติ / โดยทีมงาน", value: `${w.paidAuto} / ${w.paidManual}`, hint: "นับตามวันที่โอนแล้ว" },
              { label: "เวลาเฉลี่ยถึงอนุมัติ", value: minutesText(w.avgMinutesToDecide) },
              { label: "เวลาเฉลี่ยถึงโอนแล้ว", value: minutesText(w.avgMinutesToPay) },
            ]}
          />
        </Card>
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card title="ฝากด้วยวิธีไหน">
          <BreakdownList rows={d.byMethod} empty="ยังไม่มีรายการฝากในช่วงนี้" />
        </Card>
        <Card title="เข้าบัญชีรับเงินไหน">
          <BreakdownList rows={d.byReceiver} empty="ยังไม่มีรายการฝากในช่วงนี้" />
        </Card>
      </div>

      <Card title="ฝากกี่โมงมากที่สุด" className="mb-6">
        <HourChart hours={d.byHour} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="ลูกค้าฝากมากสุด">
          <PeopleList rows={report.customers.topDepositors} empty="ยังไม่มีรายการ" unit="ครั้ง" />
        </Card>
        <Card title="ลูกค้าถอนมากสุด">
          <PeopleList rows={report.customers.topWithdrawers} empty="ยังไม่มีรายการ" unit="ครั้ง" />
        </Card>
        <Card title="ถอนมากกว่าที่ฝาก">
          <PeopleList rows={report.customers.netOutflow} empty="ไม่มีลูกค้าที่ถอนเกินยอดฝาก" unit="ครั้งที่ถอน" />
        </Card>
      </div>
    </>
  );
}
