import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import {
  LEDGER_PAGE_SIZE,
  LEDGER_REASON_LABEL,
  getLiability,
  listLedger,
  parseLedgerFilters,
} from "../services/accounting.service";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const field =
  "h-9 rounded-xl border border-black/10 bg-white px-3 text-sm outline-none placeholder:text-black/30 focus:border-black/40";

export async function WalletLedgerView({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAccess("wallet.read");
  const raw = await searchParams;
  const f = parseLedgerFilters(raw);
  const str = (key: string) => (Array.isArray(raw[key]) ? raw[key]![0] : raw[key]) ?? "";
  const [ledger, liability] = await Promise.all([
    listLedger(access.merchant.id, f, f.page),
    getLiability(access.merchant.id),
  ]);
  const pages = Math.max(1, Math.ceil(ledger.total / LEDGER_PAGE_SIZE));
  const qs = new URLSearchParams();
  for (const key of ["reason", "q", "from", "to"]) if (str(key)) qs.set(key, str(key));
  const link = (page: number) => `${ROUTES.adminWallet}?${new URLSearchParams([...qs, ["page", String(page)]])}`;

  return (
    <>
      <PageTitle
        title="สมุดบัญชี"
        subtitle="ทุกการเคลื่อนไหวของเครดิตลูกค้า ตรวจย้อนหลังได้ทุกบรรทัด"
        actions={
          <Link
            href={`${ROUTES.adminWallet}/export?${qs}`}
            prefetch={false}
            className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3.5 text-sm text-black/70 hover:text-ink"
          >
            ส่งออก CSV
          </Link>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {[
          { label: "เครดิตคงค้างของลูกค้า", value: liability.balance, hint: `${liability.customers} บัญชี` },
          { label: "เงินเข้า (ตามตัวกรอง)", value: ledger.credit, hint: "เครดิตที่เพิ่ม" },
          { label: "เงินออก (ตามตัวกรอง)", value: ledger.debit, hint: "เครดิตที่ลด" },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-black/[0.06]">
            <div className="text-xs text-black/45">{item.label}</div>
            <div className="num mt-1 text-xl font-semibold">฿{formatBaht(item.value)}</div>
            <div className="text-xs text-black/35">{item.hint}</div>
          </div>
        ))}
      </div>

      <form method="get" className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <select name="reason" defaultValue={f.reason} className={`${field} col-span-2`}>
          <option value="">ทุกประเภท</option>
          {Object.entries(LEDGER_REASON_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <input name="q" defaultValue={f.q} placeholder="ชื่อ/username" className={`${field} col-span-2`} />
        <input type="date" name="from" defaultValue={str("from")} className={field} aria-label="ตั้งแต่" />
        <input type="date" name="to" defaultValue={str("to")} className={field} aria-label="ถึง" />
        <button type="submit" className="col-span-2 h-9 rounded-xl bg-ink px-4 text-sm font-medium text-white">
          กรอง
        </button>
      </form>

      <Card>
        {ledger.rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-black/40">ไม่มีรายการ</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm max-sm:whitespace-normal sm:whitespace-nowrap">
              <thead>
                <tr className="border-b border-black/[0.06] text-xs text-black/45">
                  <th className="px-5 py-3 font-medium">เวลา</th>
                  <th className="px-3 py-3 font-medium">ลูกค้า</th>
                  <th className="px-3 py-3 font-medium">ประเภท</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">หมายเหตุ</th>
                  <th className="px-5 py-3 text-right font-medium">จำนวน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {ledger.rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-5 py-3 text-black/55">{formatDateTime(row.created_at)}</td>
                    <td className="px-3 py-3">
                      <Link href={`${ROUTES.adminCustomers}/${row.user_id}`} className="hover:underline">
                        {row.user_name}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={row.delta_satang > 0 ? "green" : "slate"}>
                        {LEDGER_REASON_LABEL[row.reason] ?? row.reason}
                      </Badge>
                    </td>
                    <td className="max-sm:hidden max-w-[260px] truncate px-3 py-3 text-black/45">{row.note ?? ""}</td>
                    <td
                      className={`num px-5 py-3 text-right font-medium ${row.delta_satang > 0 ? "text-emerald-400" : "text-black/70"}`}
                    >
                      {row.delta_satang > 0 ? "+" : "−"}฿{formatBaht(Math.abs(row.delta_satang))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-black/[0.06] px-5 py-3 text-xs text-black/50">
            <span>
              หน้า {f.page} / {pages}
            </span>
            <div className="flex gap-3">
              {f.page > 1 && <Link href={link(f.page - 1)}>← ก่อนหน้า</Link>}
              {f.page < pages && <Link href={link(f.page + 1)}>ถัดไป →</Link>}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
