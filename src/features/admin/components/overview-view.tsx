import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import { bankName } from "@/features/banks";
import { getReceiver } from "@/features/settings/services/receiver.service";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { PollerStaleWarning } from "@/features/line/components/poller-stale-warning";
import { SENDER_MATCH_BANKS } from "@/config/constants";
import { getOverview } from "../services/overview.service";

const EVENT_NOTE: Record<string, string> = {
  parse_failed: "อ่านข้อความไม่ได้",
  not_a_deposit: "ไม่ใช่เงินเข้า",
  wrong_account: "บัญชีปลายทางไม่ตรง",
  no_pending_deposit: "ไม่มีรายการรอชำระยอดนี้",
  sender_mismatch: "ผู้โอนไม่ตรงกับลูกค้า",
  ambiguous_sender: "ผู้โอนตรงกับลูกค้าหลายคน",
  sender_unknown: "ไม่พบลูกค้าที่ตรงกับผู้โอน",
};

export async function OverviewView() {
  const merchant = await requireMerchant();
  const [data, receiver] = await Promise.all([getOverview(merchant.id), getReceiver(merchant.id)]);
  const now = data.now;
  const directMode = Boolean(receiver && SENDER_MATCH_BANKS.includes(receiver.bank));

  const stats = [
    {
      label: "ยอดฝากวันนี้",
      value: `฿${formatBaht(data.paidTodaySatang)}`,
      hint: `${data.paidTodayCount} รายการ`,
      featured: true,
    },
    {
      label: "เครดิตรวมในระบบ",
      value: `฿${formatBaht(data.totalBalanceSatang)}`,
      hint: "ยอดคงเหลือของทุกคน",
    },
    {
      label: "ผู้ใช้ทั้งหมด",
      value: data.users.toLocaleString("en-US"),
      hint: "บัญชีที่สมัครแล้ว",
    },
    { label: "รอชำระ", value: String(data.pending), hint: "ยังไม่หมดอายุ" },
  ];

  return (
    <>
      <PageTitle title="ภาพรวม" subtitle="สรุปการฝากเงินและข้อความจากธนาคารล่าสุด" />

      {!receiver && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900 ring-1 ring-amber-200/70">
          <span>
            ยังไม่ได้ตั้งค่า<strong>บัญชีผู้รับเงิน</strong> — ลูกค้าจะยังฝากเงินไม่ได้
          </span>
          <Link
            href={ROUTES.adminSettings}
            className="shrink-0 rounded-lg bg-ink px-3.5 py-1.5 font-medium text-white transition hover:bg-black/80"
          >
            ไปตั้งค่า
          </Link>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((s) =>
          s.featured ? (
            <div
              key={s.label}
              className="relative overflow-hidden rounded-2xl bg-[#0b0b0f] p-5 text-white shadow-lift ring-1 ring-white/10"
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -top-16 -right-10 h-40 w-40 rounded-full bg-white/10 blur-3xl"
              />
              <div className="relative text-[13px] text-white/55">{s.label}</div>
              <div className="num relative mt-3 text-[28px] font-semibold">{s.value}</div>
              <div className="relative mt-1 text-xs text-white/40">{s.hint}</div>
            </div>
          ) : (
            <Card key={s.label} className="p-5">
              <div className="text-[13px] text-black/50">{s.label}</div>
              <div className="num mt-3 text-[28px] font-semibold">{s.value}</div>
              <div className="mt-1 text-xs text-black/35">{s.hint}</div>
            </Card>
          ),
        )}
      </div>

      <PollerStaleWarning merchantId={merchant.id} />

      {data.unmatched > 0 && (
        <div className="mb-6 rounded-2xl bg-amber-50 px-5 py-3 text-sm text-amber-900 ring-1 ring-amber-200/70">
          มีเงินเข้า <strong>{data.unmatched}</strong> รายการที่{" "}
          {directMode
            ? "ไม่ได้เติมเครดิตให้ลูกค้า (ไม่พบลูกค้าที่ตรงกับผู้โอน หรือตรงหลายคน)"
            : "จับคู่กับคำขอฝากไม่ได้ (เช่น โอนช้าเกินเวลา หรือยอดไม่ตรง)"}{" "}
          — ดูในตารางข้อความจากธนาคารด้านล่าง
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 2xl:grid-cols-2">
        <Card title="การฝากล่าสุด">
          <Table
            head={["เวลา", "ลูกค้า", "ยอดที่ต้องโอน", "สถานะ"]}
            empty="ยังไม่มีรายการฝาก"
            rows={data.recentDeposits.map((d) => {
              const expired = d.status === "expired" || (d.status === "pending" && d.expires_at < now);
              return [
                formatDateTime(d.created_at),
                `${d.first_name} ${d.last_name}`,
                <span key="a" className="tabular-nums">
                  ฿{formatBaht(d.amount_satang)}
                </span>,
                d.status === "paid" ? (
                  <Badge key="s" tone="green">
                    ชำระแล้ว
                  </Badge>
                ) : d.status === "cancelled" ? (
                  <Badge key="s" tone="slate">
                    ยกเลิก
                  </Badge>
                ) : expired ? (
                  <Badge key="s" tone="slate">
                    หมดอายุ
                  </Badge>
                ) : (
                  <Badge key="s" tone="amber">
                    รอชำระ
                  </Badge>
                ),
              ];
            })}
          />
        </Card>

        <Card title="ข้อความจากธนาคารล่าสุด">
          <Table
            head={["เวลา", "ยอด", "ข้อความ", "ผลลัพธ์"]}
            empty="ยังไม่มีข้อความจากธนาคาร — ตั้งค่า webhook ให้มือถือส่งเข้ามา"
            rows={data.recentEvents.map((e) => [
              formatDateTime(e.received_at),
              <span key="a" className="tabular-nums">
                {e.amount_satang > 0 ? `฿${formatBaht(e.amount_satang)}` : "—"}
              </span>,
              <span
                key="t"
                className="block max-w-[340px] text-xs leading-relaxed break-words text-black/45"
                title={e.raw_text}
              >
                {e.raw_text}
              </span>,
              e.status === "matched" ? (
                <Badge key="s" tone="green">
                  จับคู่แล้ว
                </Badge>
              ) : e.status === "unmatched" ? (
                <Badge key="s" tone="amber">
                  {(directMode && e.note === "no_pending_deposit" ? "ข้อความไม่มีข้อมูลผู้โอน" : EVENT_NOTE[e.note ?? ""]) ??
                    "จับคู่ไม่ได้"}
                </Badge>
              ) : (
                <Badge key="s" tone="slate">
                  {EVENT_NOTE[e.note ?? ""] ?? "ข้าม"}
                </Badge>
              ),
            ])}
          />
        </Card>
      </div>

      {receiver && (
        <p className="mt-6 text-xs text-black/35">
          บัญชีรับเงิน: {bankName(receiver.bank)} {receiver.accountNo} ({receiver.accountName})
        </p>
      )}
    </>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (rows.length === 0) {
    return <p className="px-5 py-12 text-center text-sm text-black/35">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-black/[0.06] text-xs text-black/45">
            {head.map((h) => (
              <th key={h} className="px-5 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-black/[0.05]">
          {rows.map((cells, i) => (
            <tr key={i} className="transition-colors hover:bg-black/[0.02]">
              {cells.map((c, j) => (
                <td key={j} className="whitespace-nowrap px-5 py-3">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
