import Link from "next/link";
import { ROUTES } from "@/config/constants";
import { requireAccess } from "@/features/auth/services/merchant-session.service";
import { Icon } from "@/shared/ui/icons";
import { Card, PageTitle } from "@/shared/ui/panel";
import { btnPrimary, inputCls } from "@/shared/ui/styles";
import { formatDateTime } from "@/shared/utils/money";
import { ACTION_LABEL, auditFiltersToQuery, parseAuditFilters } from "../constants/audit-filters";
import { listAudit } from "../services/audit.service";

const ACTOR_DOT: Record<string, string> = {
  member: "bg-sky-400",
  system: "bg-black/30",
  api: "bg-violet-400",
  customer: "bg-emerald-400",
  platform: "bg-amber-400",
};

export async function AuditView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await requireAccess("audit.read");
  const filters = parseAuditFilters(await searchParams);
  const list = await listAudit(access.merchant.id, filters);
  const hasFilter = Boolean(filters.q || filters.action || filters.actor || filters.from || filters.to);

  return (
    <>
      <PageTitle
        title="บันทึกกิจกรรม"
        subtitle="ทุกการกระทำที่แตะเงิน สิทธิ์ และการตั้งค่า บันทึกไว้พร้อมผู้ทำและเวลา แก้ไขย้อนหลังไม่ได้"
        actions={
          <a
            href={`${ROUTES.adminAudit}/export${auditFiltersToQuery(filters, { page: 1 })}`}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-black/10 bg-white px-4 text-sm font-medium text-black/70 transition hover:border-black/20 hover:text-ink"
          >
            <Icon name="download" className="h-4 w-4" />
            ส่งออก CSV
          </a>
        }
      />

      <Card className="mb-4">
        <form method="get" className="grid gap-3 p-4 md:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto]">
          <div className="relative">
            <Icon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-black/35"
            />
            <input
              name="q"
              defaultValue={filters.q}
              placeholder="ค้นหาผู้ทำ ข้อความ หรือเลขอ้างอิง"
              className={`${inputCls} h-10 pl-10`}
            />
          </div>
          <select name="action" defaultValue={filters.action} className={`${inputCls} h-10`}>
            <option value="">ทุกการกระทำ</option>
            {list.actions.map((action) => (
              <option key={action} value={action}>
                {ACTION_LABEL[action] ?? action}
              </option>
            ))}
          </select>
          <input name="actor" defaultValue={filters.actor} placeholder="ชื่อผู้ทำ" className={`${inputCls} h-10`} />
          <input type="date" name="from" defaultValue={filters.from} className={`${inputCls} h-10`} aria-label="ตั้งแต่" />
          <input type="date" name="to" defaultValue={filters.to} className={`${inputCls} h-10`} aria-label="ถึง" />
          <div className="flex gap-2">
            <button type="submit" className={`${btnPrimary} h-10 w-auto px-4`}>
              ค้นหา
            </button>
            {hasFilter && (
              <Link
                href={ROUTES.adminAudit}
                className="inline-flex h-10 items-center px-3 text-sm text-black/50 hover:text-ink"
              >
                ล้าง
              </Link>
            )}
          </div>
        </form>
      </Card>

      <p className="mb-4 px-1 text-sm text-black/50">
        พบ <strong className="num text-ink">{list.total.toLocaleString("en-US")}</strong> รายการ
      </p>

      <Card>
        {list.rows.length === 0 ? (
          <p className="px-5 py-14 text-center text-sm text-black/40">ไม่พบกิจกรรม</p>
        ) : (
          <ul className="divide-y divide-black/[0.05]">
            {list.rows.map((row) => (
              <li key={row.id} className="flex items-start gap-4 px-5 py-3.5 text-sm">
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ACTOR_DOT[row.actor_type] ?? "bg-black/30"}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="leading-relaxed">{row.summary}</div>
                  <div className="mt-0.5 text-xs text-black/40">
                    {row.actor_name} · {ACTION_LABEL[row.action] ?? row.action}
                  </div>
                </div>
                <div className="shrink-0 text-xs text-black/40">{formatDateTime(row.created_at)}</div>
              </li>
            ))}
          </ul>
        )}
        {list.pageCount > 1 && (
          <div className="flex items-center justify-between border-t border-black/[0.06] px-5 py-3 text-sm">
            <span className="text-black/45">
              หน้า {list.page} / {list.pageCount}
            </span>
            <div className="flex gap-2">
              {list.page > 1 && (
                <Link
                  href={`${ROUTES.adminAudit}${auditFiltersToQuery(filters, { page: list.page - 1 })}`}
                  className="inline-flex h-9 items-center rounded-xl border border-black/10 px-3 text-xs"
                >
                  ← ก่อนหน้า
                </Link>
              )}
              {list.page < list.pageCount && (
                <Link
                  href={`${ROUTES.adminAudit}${auditFiltersToQuery(filters, { page: list.page + 1 })}`}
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
