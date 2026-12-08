import { query } from "@/shared/db";
import { signBody } from "@/shared/security/signature";
import {
  DELIVERY_BATCH_SIZE,
  DELIVERY_CLAIM_MS,
  DELIVERY_INTERVAL_MS,
  DELIVERY_MAX_ATTEMPTS,
  DELIVERY_RESPONSE_LIMIT,
  DELIVERY_TIMEOUT_MS,
} from "../constants/events";
import type { DeliveryRow } from "../models/webhook.model";

interface DispatcherGlobals {
  __webhookWorker?: boolean;
}

const globals = globalThis as unknown as DispatcherGlobals;

function retryDelayMs(attempts: number): number {
  return Math.min(30_000 * 2 ** (attempts - 1), 3_600_000);
}

interface Outcome {
  ok: boolean;
  status: number | null;
  response: string | null;
  error: string | null;
}

async function send(delivery: DeliveryRow): Promise<Outcome> {
  try {
    const response = await fetch(delivery.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "PaymentGateway-Webhook/1.0",
        "x-signature": signBody(delivery.payload, delivery.secret),
        "x-event": delivery.event,
        "x-delivery-id": String(delivery.id),
      },
      body: delivery.payload,
      redirect: "manual",
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    });
    const text = (await response.text().catch(() => "")).slice(0, DELIVERY_RESPONSE_LIMIT);
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      response: text,
      error: null,
    };
  } catch (error) {
    return {
      ok: false,
      status: null,
      response: null,
      error: error instanceof Error ? error.message.slice(0, 200) : "error",
    };
  }
}

async function claim(ids?: number[]): Promise<DeliveryRow[]> {
  const now = Date.now();
  const { rows } = await query<DeliveryRow>(
    `UPDATE webhook_deliveries SET next_at = $1
     WHERE id IN (
       SELECT id FROM webhook_deliveries
       WHERE state = 'pending' AND next_at <= $2 AND ($3::bigint[] IS NULL OR id = ANY($3))
       ORDER BY next_at LIMIT $4
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`,
    [now + DELIVERY_CLAIM_MS, now, ids ?? null, DELIVERY_BATCH_SIZE],
  );
  return rows;
}

async function settle(delivery: DeliveryRow, outcome: Outcome): Promise<void> {
  const attempts = delivery.attempts + 1;
  const now = Date.now();
  if (outcome.ok) {
    await query(
      `UPDATE webhook_deliveries SET state = 'sent', attempts = $2, last_status = $3, last_response = $4,
         last_error = NULL, delivered_at = $5 WHERE id = $1`,
      [delivery.id, attempts, outcome.status, outcome.response, now],
    );
    return;
  }
  const exhausted = attempts >= DELIVERY_MAX_ATTEMPTS;
  await query(
    `UPDATE webhook_deliveries SET state = $2, attempts = $3, next_at = $4, last_status = $5,
       last_response = $6, last_error = $7 WHERE id = $1`,
    [
      delivery.id,
      exhausted ? "failed" : "pending",
      attempts,
      now + retryDelayMs(attempts),
      outcome.status,
      outcome.response,
      outcome.error,
    ],
  );
}

export async function dispatchDeliveries(ids?: number[]): Promise<void> {
  const due = await claim(ids);
  await Promise.all(due.map(async (delivery) => settle(delivery, await send(delivery))));
}

export async function deliverNow(delivery: DeliveryRow): Promise<Outcome> {
  const outcome = await send(delivery);
  await settle({ ...delivery, attempts: 0 }, outcome);
  return outcome;
}

export function startWebhookWorker(): void {
  if (globals.__webhookWorker) return;
  globals.__webhookWorker = true;
  const tick = async () => {
    try {
      await dispatchDeliveries();
    } catch {}
    setTimeout(tick, DELIVERY_INTERVAL_MS);
  };
  setTimeout(tick, DELIVERY_INTERVAL_MS);
}
