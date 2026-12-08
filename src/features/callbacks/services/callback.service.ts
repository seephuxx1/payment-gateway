import {
  CALLBACK_BATCH_SIZE,
  CALLBACK_CLAIM_MS,
  CALLBACK_INTERVAL_MS,
  CALLBACK_MAX_ATTEMPTS,
  CALLBACK_REQUEST_TIMEOUT_MS,
} from "@/config/constants";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import { query } from "@/shared/db";
import { signBody } from "@/shared/security/signature";
import { formatSatang } from "@/shared/utils/money";

interface CallbackGlobals {
  __callbackWorker?: boolean;
}

const globals = globalThis as unknown as CallbackGlobals;

function retryDelayMs(attempts: number): number {
  return Math.min(30_000 * 2 ** (attempts - 1), 3_600_000);
}

function buildPayload(deposit: DepositRow): string {
  return JSON.stringify({
    event: "deposit.paid",
    depositId: deposit.id,
    userId: deposit.user_id,
    externalRef: deposit.external_ref,
    amount: formatSatang(deposit.amount_satang),
    paidAt: deposit.paid_at ? new Date(deposit.paid_at).toISOString() : null,
  });
}

async function webhookSecretOf(merchantId: number): Promise<string | null> {
  const { rows } = await query<{ webhook_secret: string }>("SELECT webhook_secret FROM merchants WHERE id = $1", [
    merchantId,
  ]);
  return rows[0]?.webhook_secret ?? null;
}

async function deliver(deposit: DepositRow): Promise<boolean> {
  const key = await webhookSecretOf(deposit.merchant_id);
  if (!key || !deposit.callback_url) return false;
  const body = buildPayload(deposit);
  try {
    const response = await fetch(deposit.callback_url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-signature": signBody(body, key) },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(CALLBACK_REQUEST_TIMEOUT_MS),
    });
    return response.status >= 200 && response.status < 300;
  } catch {
    return false;
  }
}

async function claim(depositId?: number): Promise<DepositRow[]> {
  const now = Date.now();
  const { rows } = await query<DepositRow>(
    `UPDATE deposits SET callback_next_at = $1
     WHERE id IN (
       SELECT id FROM deposits
       WHERE callback_state = 'pending' AND callback_next_at <= $2 AND ($3::bigint IS NULL OR id = $3)
       ORDER BY callback_next_at LIMIT $4
       FOR UPDATE SKIP LOCKED
     )
     RETURNING *`,
    [now + CALLBACK_CLAIM_MS, now, depositId ?? null, CALLBACK_BATCH_SIZE],
  );
  return rows;
}

async function settle(deposit: DepositRow, delivered: boolean): Promise<void> {
  const attempts = deposit.callback_attempts + 1;
  if (delivered) {
    await query("UPDATE deposits SET callback_state = 'sent', callback_attempts = $1 WHERE id = $2", [
      attempts,
      deposit.id,
    ]);
    return;
  }
  if (attempts >= CALLBACK_MAX_ATTEMPTS) {
    await query("UPDATE deposits SET callback_state = 'failed', callback_attempts = $1 WHERE id = $2", [
      attempts,
      deposit.id,
    ]);
    return;
  }
  await query("UPDATE deposits SET callback_attempts = $1, callback_next_at = $2 WHERE id = $3", [
    attempts,
    Date.now() + retryDelayMs(attempts),
    deposit.id,
  ]);
}

export async function dispatchCallbacks(depositId?: number): Promise<void> {
  const due = await claim(depositId);
  await Promise.all(due.map(async (deposit) => settle(deposit, await deliver(deposit))));
}

export function startCallbackWorker(): void {
  if (globals.__callbackWorker) return;
  globals.__callbackWorker = true;
  const tick = async () => {
    try {
      await dispatchCallbacks();
    } catch {}
    setTimeout(tick, CALLBACK_INTERVAL_MS);
  };
  setTimeout(tick, CALLBACK_INTERVAL_MS);
}
