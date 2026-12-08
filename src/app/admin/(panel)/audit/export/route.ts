import { ACTION_LABEL, listAudit, parseAuditFilters } from "@/features/audit";
import { getAccess } from "@/features/auth/services/merchant-session.service";

const EXPORT_LIMIT = 5000;

function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export async function GET(request: Request) {
  const access = await getAccess();
  if (!access || !access.can("audit.read")) return new Response("forbidden", { status: 403 });

  const filters = parseAuditFilters(Object.fromEntries(new URL(request.url).searchParams));
  const { rows } = await listAudit(access.merchant.id, filters, { limit: EXPORT_LIMIT, paged: false });
  const stamp = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().replace("T", " ").slice(0, 19);
  const lines = rows.map((row) =>
    [
      stamp(row.created_at),
      row.actor_name,
      ACTION_LABEL[row.action] ?? row.action,
      row.summary,
      row.target_type ?? "",
      row.target_id ?? "",
    ]
      .map(cell)
      .join(","),
  );
  const header = ["เวลา", "ผู้ทำ", "การกระทำ", "รายละเอียด", "ประเภทอ้างอิง", "เลขอ้างอิง"].map(cell).join(",");

  return new Response(`﻿${[header, ...lines].join("\r\n")}\r\n`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
