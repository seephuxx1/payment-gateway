import { query } from "@/shared/db";
import { randomToken } from "@/shared/security/crypto";
import { formatSatang } from "@/shared/utils/money";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import type { DeliveryRow } from "../models/webhook.model";
import type { WebhookEventName } from "../constants/events";
import { dispatchDeliveries } from "./dispatcher.service";

export interface EmitOptions {
  refType?: string;
  refId?: number;
  extraUrl?: { url: string; secret: string } | null;
  legacy?: Record<string, unknown>;
}

export async function emitEvent(
  merchantId: number,
  event: WebhookEventName,
  data: Record<string, unknown>,
  options: EmitOptions = {},
): Promise<number[]> {
  const targets: { endpointId: number | null; url: string; secret: string }[] = [];

  const endpoints = await query<{ id: number; url: string; secret: string }>(
    "SELECT id, url, secret FROM webhook_endpoints WHERE merchant_id = $1 AND active AND $2 = ANY(events)",
    [merchantId, event],
  );
  for (const endpoint of endpoints.rows) {
    targets.push({ endpointId: endpoint.id, url: endpoint.url, secret: endpoint.secret });
  }
  if (options.extraUrl && !targets.some((target) => target.url === options.extraUrl?.url)) {
    targets.push({ endpointId: null, url: options.extraUrl.url, secret: options.extraUrl.secret });
  }
  if (targets.length === 0) return [];

  const now = Date.now();
  const ids: number[] = [];
  const mode = await query<{ test: boolean }>("SELECT sandbox_of IS NOT NULL AS test FROM merchants WHERE id = $1", [
    merchantId,
  ]);
  const livemode = !mode.rows[0]?.test;
  for (const target of targets) {
    const payload = JSON.stringify({
      id: `evt_${randomToken(12)}`,
      event,
      livemode,
      createdAt: new Date(now).toISOString(),
      ...(options.legacy ?? {}),
      data,
    });
    const { rows } = await query<{ id: number }>(
      `INSERT INTO webhook_deliveries
         (merchant_id, endpoint_id, url, secret, event, ref_type, ref_id, payload, next_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9) RETURNING id`,
      [
        merchantId,
        target.endpointId,
        target.url,
        target.secret,
        event,
        options.refType ?? null,
        options.refId ?? null,
        payload,
        now,
      ],
    );
    ids.push(rows[0].id);
  }
  void dispatchDeliveries(ids).catch(() => undefined);
  return ids;
}

function depositEventData(deposit: DepositRow): Record<string, unknown> {
  return {
    depositId: deposit.id,
    userId: deposit.user_id,
    externalRef: deposit.external_ref,
    amount: formatSatang(deposit.amount_satang),
    receiverId: deposit.receiver_id,
    status: deposit.status,
    paidAt: deposit.paid_at ? new Date(deposit.paid_at).toISOString() : null,
  };
}

export async function emitDepositPaid(merchantId: number, depositId: number): Promise<void> {
  const { rows } = await query<DepositRow & { webhook_secret: string }>(
    `SELECT d.*, m.webhook_secret FROM deposits d JOIN merchants m ON m.id = d.merchant_id
     WHERE d.merchant_id = $1 AND d.id = $2`,
    [merchantId, depositId],
  );
  const deposit = rows[0];
  if (!deposit) return;
  const data = depositEventData(deposit);
  await emitEvent(merchantId, "deposit.paid", data, {
    refType: "deposit",
    refId: deposit.id,
    extraUrl: deposit.callback_url ? { url: deposit.callback_url, secret: deposit.webhook_secret } : null,
    legacy: data,
  });
}

export async function listDeliveries(
  merchantId: number,
  options: { endpointId?: number; refType?: string; refId?: number; limit?: number } = {},
): Promise<DeliveryRow[]> {
  const clauses = ["merchant_id = $1"];
  const params: unknown[] = [merchantId];
  if (options.endpointId) {
    params.push(options.endpointId);
    clauses.push(`endpoint_id = $${params.length}`);
  }
  if (options.refType && options.refId) {
    params.push(options.refType, options.refId);
    clauses.push(`ref_type = $${params.length - 1} AND ref_id = $${params.length}`);
  }
  const { rows } = await query<DeliveryRow>(
    `SELECT * FROM webhook_deliveries WHERE ${clauses.join(" AND ")} ORDER BY id DESC LIMIT ${options.limit ?? 50}`,
    params,
  );
  return rows;
}

export async function retryDelivery(merchantId: number, id: number): Promise<boolean> {
  const result = await query(
    `UPDATE webhook_deliveries SET state = 'pending', attempts = 0, next_at = $3
     WHERE merchant_id = $1 AND id = $2 AND state <> 'sent'`,
    [merchantId, id, Date.now()],
  );
  if ((result.rowCount ?? 0) > 0) void dispatchDeliveries([id]).catch(() => undefined);
  return (result.rowCount ?? 0) > 0;
}
