import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { DepositStatusBadge } from "@/features/deposits/components/status-badge";
import { matchMethodLabel, referenceOf } from "@/features/deposits/constants/deposit-display";
import { Icon } from "@/shared/ui/icons";
import { Card, PageTitle } from "@/shared/ui/panel";
import { btnPrimary, inputCls } from "@/shared/ui/styles";
import { formatBaht, formatDateTime } from "@/shared/utils/money";
import { METHOD_OPTIONS, STATUS_OPTIONS, filtersToQuery, parsePaymentFilters } from "../constants/payment-filters";
import { listPayments } from "../services/payment.service";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const selectCls = `${inputCls} h-10 pr-8`;

export async function PaymentsView({ searchParams }: { searchParams: SearchParams }) {
  const access = await requireAccess("payments.read");
  const { merchant } = access;
  const filters = parsePaymentFilters(await searchParams);
  const list = await listPayments(merchant.id, filters);
  const now = list.now;
  const hasFilter = Boolean(
    filters.q || filters.status !== "all" || filters.method !== "all" || filters.from || filters.to,
  );
  const exportHref = `${ROUTES.adminPayments}/export${filtersToQuery(filters, { page: 1 })}`;

  return (
    <>
      <PageTitle
        title="ธุรกรรม"
        subtitle="ค้นหา กรอง และติดตามรายการฝากเงินทั้งหมดของร้าน"
        actions={
          <>
            {access.can("payments.manage") && (
              <Link
                href={`${ROUTES.adminPayments}/slip`}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-white transition hover:opacity-85"
              >
                เติมเครดิตจากสลิป
              </Link>
            )}
            <a
              href={exportHref}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:border-black/20 hover:text-ink"
            >
              <Icon name="download" className="h-4 w-4" />
              ส่งออก CSV
            </a>
          </>
        }
      />

      <Card className="mb-4">
        <form
          method="get"
          className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))] xl:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))_auto]"
        >
          <div className="relative md:col-span-3 xl:col-span-1">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-black/35"
            />
            <input
              name="q"
              defaultValue={filters.q}
              placeholder="ค้นหาชื่อลูกค้า เลขที่ ยอด หรืออ้างอิง"
              className={`${inputCls} h-10 pl-10`}
              aria-label="ค้นหา"
            />
          </div>
          <select name="status" defaultValue={filters.status} className={selectCls} aria-label="สถานะ">
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select name="method" defaultValue={filters.method} className={selectCls} aria-label="วิธีจับคู่">
            {METHOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2 sm:contents">
            <input
              type="date"
              name="from"
              defaultValue={filters.from}
              className={`${inputCls} h-10`}
              aria-label="ตั้งแต่วันที่"
            />
            <input type="date" name="to" defaultValue={filters.to} className={`${inputCls} h-10`} aria-label="ถึงวันที่" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className={`${btnPrimary} h-10 w-auto px-4`}>
              ค้นหา
            </button>
            {hasFilter && (
              <Link
                href={ROUTES.adminPayments}
                className="inline-flex h-10 items-center rounded-xl px-3 text-sm text-black/50 transition hover:text-ink"
              >
                ล้าง
              </Link>
            )}
          </div>
        </form>
      </Card>

      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-1 px-1 text-sm text-black/50">
        <span>
          พบ <strong className="num text-ink">{list.total.toLocaleString("en-US")}</strong> รายการ
        </span>
        <span>
          ชำระแล้ว <strong className="num text-ink">{list.paidCount.toLocaleString("en-US")}</strong> รายการ · รวม{" "}
          <strong className="num text-ink">฿{formatBaht(list.paidSatang)}</strong>
        </span>
      </div>

      <Card>
        {list.rows.length === 0 ? (
          <div className="px-5 py-16 text-center">
            <div className="text-sm font-medium">{hasFilter ? "ไม่พบรายการที่ตรงกับตัวกรอง" : "ยังไม่มีรายการฝากเงิน"}</div>
            <p className="mt-1 text-xs text-black/40">
              {hasFilter ? "ลองเปลี่ยนคำค้นหาหรือช่วงวันที่" : "เมื่อลูกค้าเริ่มฝากเงิน รายการจะแสดงที่นี่"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm max-sm:whitespace-normal sm:whitespace-nowrap">
              <thead>
                <tr className="border-b border-black/[0.06] text-xs text-black/45">
                  <th className="px-5 py-3 font-medium">รายการ</th>
                  <th className="px-3 py-3 font-medium">ลูกค้า</th>
                  <th className="px-3 py-3 text-right font-medium">ยอด</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">วิธีจับคู่</th>
                  <th className="max-sm:hidden px-3 py-3 font-medium">อ้างอิง</th>
                  <th className="px-3 py-3 font-medium">สถานะ</th>
                  <th className="max-sm:hidden px-5 py-3 font-medium">สร้างเมื่อ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05]">
                {list.rows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-black/[0.02]">
                    <td className="px-5 py-3">
                      <Link
                        href={`${ROUTES.adminPayments}/${row.id}`}
                        className="font-mono text-xs font-medium text-ink hover:underline"
                      >
                        {referenceOf(row.id)}
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <div>
                        {row.first_name} {row.last_name}
                      </div>
                      {row.username && <div className="text-[11px] text-black/35">@{row.username}</div>}
                    </td>
                    <td className="num px-3 py-3 text-right font-semibold">฿{formatBaht(row.amount_satang)}</td>
                    <td className="max-sm:hidden px-3 py-3 text-black/55">{matchMethodLabel(row.match_key)}</td>
                    <td className="max-sm:hidden px-3 py-3 font-mono text-xs text-black/45">
                      {row.external_ref ?? "—"}
                    </td>
                    <td className="px-3 py-3">
                      <DepositStatusBadge deposit={row} now={now} />
                    </td>
                    <td className="max-sm:hidden px-5 py-3 whitespace-nowrap text-black/50">
                      {formatDateTime(row.created_at)}
                    </td>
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
              <PageLink
                disabled={list.page <= 1}
                href={`${ROUTES.adminPayments}${filtersToQuery(filters, { page: list.page - 1 })}`}
              >
                <Icon name="chevronLeft" className="h-4 w-4" />
                ก่อนหน้า
              </PageLink>
              <PageLink
                disabled={list.page >= list.pageCount}
                href={`${ROUTES.adminPayments}${filtersToQuery(filters, { page: list.page + 1 })}`}
              >
                ถัดไป
                <Icon name="chevronRight" className="h-4 w-4" />
              </PageLink>
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  const cls = "inline-flex h-9 items-center gap-1 rounded-xl border border-black/10 px-3 text-xs font-medium";
  if (disabled) return <span className={`${cls} cursor-not-allowed text-black/25`}>{children}</span>;
  return (
    <Link href={href} className={`${cls} text-black/70 transition hover:border-black/20 hover:text-ink`}>
      {children}
    </Link>
  );
}
