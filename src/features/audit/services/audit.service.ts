import { BANGKOK_OFFSET_MS, DAY_MS } from "@/config/constants";
import { query } from "@/shared/db";
import type { AuditActor, AuditFilters, AuditRow } from "../models/audit.model";

const AUDIT_PAGE_SIZE = 30;

export interface AuditEntry {
  merchantId: number;
  actor: AuditActor;
  action: string;
  summary: string;
  targetType?: string;
  targetId?: string | number;
  meta?: Record<string, unknown>;
}

export const SYSTEM_ACTOR: AuditActor = { type: "system", name: "ระบบ" };

export async function recordAudit(entry: AuditEntry): Promise<void> {
  await query(
    `INSERT INTO audit_logs (merchant_id, actor_type, actor_id, actor_name, action, target_type, target_id, summary, meta, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      entry.merchantId,
      entry.actor.type,
      entry.actor.id ?? null,
      entry.actor.name,
      entry.action,
      entry.targetType ?? null,
      entry.targetId === undefined ? null : String(entry.targetId),
      entry.summary,
      entry.meta ? JSON.stringify(entry.meta) : null,
      Date.now(),
    ],
  ).catch(() => {});
}

function dayStart(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) - BANGKOK_OFFSET_MS;
}

export async function listAudit(
  merchantId: number,
  filters: AuditFilters,
  options: { limit?: number; paged?: boolean } = {},
): Promise<{ rows: AuditRow[]; total: number; page: number; pageCount: number; actions: string[] }> {
  const clauses = ["merchant_id = $1"];
  const params: unknown[] = [merchantId];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (filters.q) {
    const like = add(`%${filters.q.replace(/[%_\\]/g, "\\$&")}%`);
    clauses.push(`(summary ILIKE ${like} OR actor_name ILIKE ${like} OR COALESCE(target_id, '') ILIKE ${like})`);
  }
  if (filters.action) clauses.push(`action = ${add(filters.action)}`);
  if (filters.actor) clauses.push(`actor_name = ${add(filters.actor)}`);
  if (filters.from) clauses.push(`created_at >= ${add(dayStart(filters.from))}`);
  if (filters.to) clauses.push(`created_at < ${add(dayStart(filters.to) + DAY_MS)}`);
  const where = clauses.join(" AND ");
  const pageSize = options.limit ?? AUDIT_PAGE_SIZE;

  const [count, actions] = await Promise.all([
    query<{ total: number }>(`SELECT count(*)::int AS total FROM audit_logs WHERE ${where}`, params),
    query<{ action: string }>("SELECT DISTINCT action FROM audit_logs WHERE merchant_id = $1 ORDER BY action", [
      merchantId,
    ]),
  ]);
  const total = count.rows[0].total;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = options.paged === false ? 1 : Math.min(filters.page, pageCount);
  const offset = options.paged === false ? 0 : (page - 1) * pageSize;
  const { rows } = await query<AuditRow>(
    `SELECT * FROM audit_logs WHERE ${where} ORDER BY id DESC LIMIT ${pageSize} OFFSET ${offset}`,
    params,
  );
  return { rows, total, page, pageCount, actions: actions.rows.map((row) => row.action) };
}
