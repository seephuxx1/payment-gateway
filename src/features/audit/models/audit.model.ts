export interface AuditRow {
  id: number;
  merchant_id: number;
  actor_type: "member" | "system" | "api" | "customer" | "platform";
  actor_id: number | null;
  actor_name: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  summary: string;
  meta: Record<string, unknown> | null;
  created_at: number;
}

export interface AuditActor {
  type: AuditRow["actor_type"];
  id?: number | null;
  name: string;
}

export interface AuditFilters {
  q: string;
  action: string;
  actor: string;
  from: string;
  to: string;
  page: number;
}
