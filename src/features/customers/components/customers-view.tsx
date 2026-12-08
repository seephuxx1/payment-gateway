import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { bankName } from "@/features/banks";
import { Icon } from "@/shared/ui/icons";
import { Badge, Card, PageTitle } from "@/shared/ui/panel";
import { btnPrimary, inputCls } from "@/shared/ui/styles";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { listCustomers } from "../services/customer.service";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

export async function CustomersView({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAccess("customers.read");
  const raw = await searchParams;
  const q = one(raw.q).trim().slice(0, 80);
  const status = one(raw.status) === "blocked" ? "blocked" : "all";
  const page = Math.max(1, Number(one(raw.page)) || 1);
  const list = await listCustomers(access.merchant.id, { q, status, page });
  const query = (overrides: Record<string, string | number>) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status !== "all") params.set("status", status);
    for (const [key, value] of Object.entries(overrides)) params.set(key, String(value));
    return `?${params.toString()}`;
  };

  return (
    <>
      <PageTitle title="ลูกค้า" subtitle="ผู้ใช้ทั้งหมดของร้าน พร้อมยอดเครดิตและประวัติการฝาก" />

      <Card className="mb-4">
        <form method="get" className="flex flex-col gap-3 p-4 sm:flex-row">
          <div className="relative flex-1">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-black/35"
            />
            <input
              name="q"
              defaultValue={q}
              placeholder="ค้นหาชื่อ ชื่อผู้ใช้ หรือเลขบัญชี"
              className={`${inputCls} h-10 pl-10`}
            />
          </div>
          <select name="status" defaultValue={status} className={`${inputCls} h-10 sm:w-44`}>
            <option value="all">ทุกสถานะ</option>
            <option value="blocked">ถูกระงับ</option>
          </select>
          <button type="submit" className={`${btnPrimary} h-10 w-auto px-5`}>
            ค้นหา
          </button>
        </form>
      </Card>

      <p className="mb-4 px-1 text-sm text-black/50">
        พบ <strong className="num text-ink">{list.total.toLocaleString("en-US")}</strong> คน
      </p>

      <Card>
        {list.rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-black/40">ไม่พบลูกค้า</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm max-sm:whitespace-normal sm:whitespace-nowrap">
              <thead>
                <tr className="border-b border-black/[0.06] text-xs text-black/45">
                  <th className="px-5 py-3 font-medium">ลูกค้า</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">บัญชีธนาคาร</th>
                  <th className="px-3 py-3 text-right font-medium">เครดิตคงเหลือ</th>
                  <th className="max-sm:hidden px-3 py-3 text-right font-medium">ฝากสะสม</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">ฝากล่าสุด</th>
                  <th className="max-sm:hidden px-5 py-3 font-medium">สมัครเมื่อ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {list.rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-black/[0.02]">
                    <td className="px-5 py-3">
                      <Link href={`${ROUTES.adminCustomers}/${row.id}`} className="font-medium hover:underline">
                        {row.first_name} {row.last_name}
                      </Link>
                      <div className="flex items-center gap-2 text-[11px] text-black/35">
                        {row.username ? `@${row.username}` : "—"}
                        {row.blocked_at && <Badge tone="rose">ระงับ</Badge>}
                      </div>
                    </td>
                    <td className="max-sm:hidden px-3 py-3 text-black/60">
                      {bankName(row.bank)} •••• {row.account_no.slice(-4)}
                    </td>
                    <td className="num px-3 py-3 text-right font-semibold">฿{formatBaht(row.balance_satang)}</td>
                    <td className="max-sm:hidden num px-3 py-3 text-right text-black/60">
                      ฿{formatBaht(row.deposit_sum)} <span className="text-black/30">({row.deposit_count})</span>
                    </td>
                    <td className="max-sm:hidden px-3 py-3 text-black/50">
                      {row.last_deposit_at ? formatDateTime(row.last_deposit_at) : "—"}
                    </td>
                    <td className="max-sm:hidden px-5 py-3 text-black/50">{formatDateTime(row.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.pageCount > 1 && (
          <div className="flex items-center justify-between border-t border-black/[0.06] px-5 py-3 text-sm">
            <span className="text-black/45">
              หน้า {list.page} / {list.pageCount}
            </span>
            <div className="flex gap-2">
              {list.page > 1 && (
                <Link
                  href={query({ page: list.page - 1 })}
                  className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3 text-xs"
                >
                  ← ก่อนหน้า
                </Link>
              )}
              {list.page < list.pageCount && (
                <Link
                  href={query({ page: list.page + 1 })}
                  className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3 text-xs"
                >
                  ถัดไป →
                </Link>
              )}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}
