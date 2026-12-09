import {
  DEPOSIT_TTL_MS,
  HISTORY_ROW_LIMIT,
  MAX_DEPOSIT_SLOT_OFFSET,
  MONEY_LOCK_ID,
  SENDER_MATCH_BANKS,
} from "@/config/constants";
import { readReceiver, readReceiverAny } from "@/features/receivers/services/receiver.service";
import { query, transaction } from "@/shared/db";
import { randomToken } from "@/shared/security/crypto";
import type { CancelDepositResult, CreateDepositResult, DepositRow } from "../models/deposit.model";
import type { CreateDepositOptions } from "../requests/create-deposit.request";

const LOCK_SQL = "SELECT pg_advisory_xact_lock($1::int, $2::int)";

export function createDeposit(
  merchantId: number,
  userId: number,
  baseSatang: number,
  options: CreateDepositOptions = { externalRef: null, callbackUrl: null },
): Promise<CreateDepositResult> {
  return transaction(async (client): Promise<CreateDepositResult> => {
    await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchantId]);

    const receiver = await readReceiver((text, params) => client.query(text, params), merchantId, options.receiverId);
    if (!receiver) return { ok: false, error: "receiver_not_configured" };

    const blocked = await client.query(
      "SELECT 1 FROM users WHERE id = $1 AND merchant_id = $2 AND blocked_at IS NOT NULL",
      [userId, merchantId],
    );
    if ((blocked.rowCount ?? 0) > 0) return { ok: false, error: "customer_blocked" };

    const now = Date.now();
    await client.query(
      "UPDATE deposits SET status = 'expired' WHERE merchant_id = $1 AND status = 'pending' AND expires_at < $2",
      [merchantId, now],
    );

    if (options.externalRef) {
      const found = await client.query<DepositRow>(
        "SELECT * FROM deposits WHERE merchant_id = $1 AND external_ref = $2",
        [merchantId, options.externalRef],
      );
      const existing = found.rows[0];
      if (existing) {
        const existingReceiver =
          (existing.receiver_id &&
            (await readReceiverAny((t, p) => client.query(t, p), merchantId, existing.receiver_id))) ||
          receiver;
        return existing.user_id === userId && existing.base_satang === baseSatang
          ? { ok: true, deposit: existing, receiver: existingReceiver, existing: true }
          : { ok: false, error: "external_ref_conflict" };
      }
    }

    const token = randomToken(18);
    const common = [options.externalRef, options.callbackUrl, options.returnUrl ?? null, token, options.memo ?? null];

    if (SENDER_MATCH_BANKS.includes(receiver.bank)) {
      const matchKey = `u${userId}`;
      const same = await client.query<DepositRow>(
        `SELECT * FROM deposits
         WHERE merchant_id = $1 AND receiver_id = $2 AND status = 'pending' AND amount_satang = $3
           AND match_key = $4 AND expires_at >= $5`,
        [merchantId, receiver.id, baseSatang, matchKey, now],
      );
      if (same.rows[0]) return { ok: true, deposit: same.rows[0], receiver, existing: true };

      const created = await client.query<DepositRow>(
        `INSERT INTO deposits
           (merchant_id, receiver_id, user_id, base_satang, amount_satang, created_at, expires_at,
            external_ref, callback_url, return_url, checkout_token, memo, match_key)
         VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [merchantId, receiver.id, userId, baseSatang, now, now + DEPOSIT_TTL_MS, ...common, matchKey],
      );
      return { ok: true, deposit: created.rows[0], receiver, existing: false };
    }

    const taken = new Set(
      (
        await client.query<{ amount_satang: number }>(
          `SELECT amount_satang FROM deposits
           WHERE merchant_id = $1 AND receiver_id = $2 AND status = 'pending' AND match_key IS NULL
             AND amount_satang BETWEEN $3 AND $4`,
          [merchantId, receiver.id, baseSatang + 1, baseSatang + MAX_DEPOSIT_SLOT_OFFSET],
        )
      ).rows.map((row) => row.amount_satang),
    );

    const free: number[] = [];
    for (let offset = 1; offset <= MAX_DEPOSIT_SLOT_OFFSET; offset++) {
      if (!taken.has(baseSatang + offset)) free.push(baseSatang + offset);
    }
    if (free.length === 0) return { ok: false, error: "no_free_amount" };

    const amount = free[Math.floor(Math.random() * free.length)];
    const { rows } = await client.query<DepositRow>(
      `INSERT INTO deposits
         (merchant_id, receiver_id, user_id, base_satang, amount_satang, created_at, expires_at,
          external_ref, callback_url, return_url, checkout_token, memo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [merchantId, receiver.id, userId, baseSatang, amount, now, now + DEPOSIT_TTL_MS, ...common],
    );
    return { ok: true, deposit: rows[0], receiver, existing: false };
  });
}

export async function getDeposit(merchantId: number, id: number): Promise<DepositRow | undefined> {
  await query(
    `UPDATE deposits SET status = 'expired'
     WHERE merchant_id = $1 AND id = $2 AND status = 'pending' AND expires_at < $3`,
    [merchantId, id, Date.now()],
  );
  const { rows } = await query<DepositRow>("SELECT * FROM deposits WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    id,
  ]);
  return rows[0];
}

export async function getActiveDeposit(merchantId: number, userId: number): Promise<DepositRow | undefined> {
  const { rows } = await query<DepositRow>(
    `SELECT * FROM deposits
     WHERE merchant_id = $1 AND user_id = $2 AND status = 'pending' AND expires_at >= $3
     ORDER BY id DESC LIMIT 1`,
    [merchantId, userId, Date.now()],
  );
  return rows[0];
}

export async function listUserDeposits(
  merchantId: number,
  userId: number,
  limit = HISTORY_ROW_LIMIT,
): Promise<DepositRow[]> {
  await query(
    `UPDATE deposits SET status = 'expired'
     WHERE merchant_id = $1 AND user_id = $2 AND status = 'pending' AND expires_at < $3`,
    [merchantId, userId, Date.now()],
  );
  const { rows } = await query<DepositRow>(
    "SELECT * FROM deposits WHERE merchant_id = $1 AND user_id = $2 ORDER BY id DESC LIMIT $3",
    [merchantId, userId, limit],
  );
  return rows;
}

export function cancelDeposit(merchantId: number, depositId: number, userId?: number): Promise<CancelDepositResult> {
  return transaction(async (client): Promise<CancelDepositResult> => {
    await client.query(LOCK_SQL, [MONEY_LOCK_ID, merchantId]);

    const { rows } = await client.query<DepositRow>(
      "SELECT * FROM deposits WHERE merchant_id = $1 AND id = $2 FOR UPDATE",
      [merchantId, depositId],
    );
    const deposit = rows[0];
    if (!deposit || (userId !== undefined && deposit.user_id !== userId)) return { ok: false, error: "not_found" };
    if (deposit.status === "paid") return { ok: false, error: "already_paid" };
    if (deposit.status !== "pending") return { ok: false, error: "not_cancellable" };

    const updated = await client.query<DepositRow>(
      "UPDATE deposits SET status = 'cancelled' WHERE id = $1 RETURNING *",
      [depositId],
    );
    return { ok: true, deposit: updated.rows[0] };
  });
}

export async function getDepositByExternalRef(
  merchantId: number,
  externalRef: string,
): Promise<DepositRow | undefined> {
  await query(
    `UPDATE deposits SET status = 'expired'
     WHERE merchant_id = $1 AND external_ref = $2 AND status = 'pending' AND expires_at < $3`,
    [merchantId, externalRef, Date.now()],
  );
  const { rows } = await query<DepositRow>("SELECT * FROM deposits WHERE merchant_id = $1 AND external_ref = $2", [
    merchantId,
    externalRef,
  ]);
  return rows[0];
}

export async function getLatestPaidDeposit(merchantId: number, userId: number): Promise<DepositRow | undefined> {
  const { rows } = await query<DepositRow>(
    "SELECT * FROM deposits WHERE merchant_id = $1 AND user_id = $2 AND status = 'paid' ORDER BY id DESC LIMIT 1",
    [merchantId, userId],
  );
  return rows[0];
}
