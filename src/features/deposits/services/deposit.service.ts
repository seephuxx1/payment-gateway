import {
  DEPOSIT_TTL_MS,
  HISTORY_ROW_LIMIT,
  MAX_DEPOSIT_SLOT_OFFSET,
  MONEY_LOCK_ID,
  SENDER_MATCH_BANKS,
} from "@/config/constants";
import { readReceiver } from "@/features/settings/services/receiver.service";
import { query, transaction } from "@/shared/db";
import type { CreateDepositOptions } from "../requests/create-deposit.request";
import type { CancelDepositResult, CreateDepositResult, DepositRow } from "../models/deposit.model";

export function createDeposit(
  userId: number,
  baseSatang: number,
  options: CreateDepositOptions = { externalRef: null, callbackUrl: null },
): Promise<CreateDepositResult> {
  return transaction(async (client): Promise<CreateDepositResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MONEY_LOCK_ID]);

    const receiver = await readReceiver((text, params) => client.query(text, params));
    if (!receiver) return { ok: false, error: "receiver_not_configured" };

    const now = Date.now();
    await client.query("UPDATE deposits SET status = 'expired' WHERE status = 'pending' AND expires_at < $1", [now]);

    if (options.externalRef) {
      const found = await client.query<DepositRow>("SELECT * FROM deposits WHERE external_ref = $1", [
        options.externalRef,
      ]);
      const existing = found.rows[0];
      if (existing) {
        return existing.user_id === userId && existing.base_satang === baseSatang
          ? { ok: true, deposit: existing, receiver, existing: true }
          : { ok: false, error: "external_ref_conflict" };
      }
    }

    if (SENDER_MATCH_BANKS.includes(receiver.bank)) {
      const matchKey = `u${userId}`;
      const same = await client.query<DepositRow>(
        `SELECT * FROM deposits
         WHERE status = 'pending' AND amount_satang = $1 AND match_key = $2 AND expires_at >= $3`,
        [baseSatang, matchKey, now],
      );
      if (same.rows[0]) return { ok: true, deposit: same.rows[0], receiver, existing: true };

      const created = await client.query<DepositRow>(
        `INSERT INTO deposits
           (user_id, base_satang, amount_satang, created_at, expires_at, external_ref, callback_url, match_key)
         VALUES ($1, $2, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [userId, baseSatang, now, now + DEPOSIT_TTL_MS, options.externalRef, options.callbackUrl, matchKey],
      );
      return { ok: true, deposit: created.rows[0], receiver, existing: false };
    }

    const taken = new Set(
      (
        await client.query<{ amount_satang: number }>(
          `SELECT amount_satang FROM deposits
           WHERE status = 'pending' AND amount_satang BETWEEN $1 AND $2`,
          [baseSatang + 1, baseSatang + MAX_DEPOSIT_SLOT_OFFSET],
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
      `INSERT INTO deposits (user_id, base_satang, amount_satang, created_at, expires_at, external_ref, callback_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [userId, baseSatang, amount, now, now + DEPOSIT_TTL_MS, options.externalRef, options.callbackUrl],
    );
    return { ok: true, deposit: rows[0], receiver, existing: false };
  });
}

export async function getDeposit(id: number): Promise<DepositRow | undefined> {
  await query("UPDATE deposits SET status = 'expired' WHERE id = $1 AND status = 'pending' AND expires_at < $2", [
    id,
    Date.now(),
  ]);
  const { rows } = await query<DepositRow>("SELECT * FROM deposits WHERE id = $1", [id]);
  return rows[0];
}

export async function getActiveDeposit(userId: number): Promise<DepositRow | undefined> {
  const { rows } = await query<DepositRow>(
    `SELECT * FROM deposits
     WHERE user_id = $1 AND status = 'pending' AND expires_at >= $2
     ORDER BY id DESC LIMIT 1`,
    [userId, Date.now()],
  );
  return rows[0];
}

export async function listUserDeposits(userId: number, limit = HISTORY_ROW_LIMIT): Promise<DepositRow[]> {
  await query("UPDATE deposits SET status = 'expired' WHERE user_id = $1 AND status = 'pending' AND expires_at < $2", [
    userId,
    Date.now(),
  ]);
  const { rows } = await query<DepositRow>("SELECT * FROM deposits WHERE user_id = $1 ORDER BY id DESC LIMIT $2", [
    userId,
    limit,
  ]);
  return rows;
}

export function cancelDeposit(depositId: number, userId?: number): Promise<CancelDepositResult> {
  return transaction(async (client): Promise<CancelDepositResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MONEY_LOCK_ID]);

    const { rows } = await client.query<DepositRow>("SELECT * FROM deposits WHERE id = $1 FOR UPDATE", [depositId]);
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

export async function getDepositByExternalRef(externalRef: string): Promise<DepositRow | undefined> {
  await query(
    "UPDATE deposits SET status = 'expired' WHERE external_ref = $1 AND status = 'pending' AND expires_at < $2",
    [externalRef, Date.now()],
  );
  const { rows } = await query<DepositRow>("SELECT * FROM deposits WHERE external_ref = $1", [externalRef]);
  return rows[0];
}

export async function getLatestPaidDeposit(userId: number): Promise<DepositRow | undefined> {
  const { rows } = await query<DepositRow>(
    "SELECT * FROM deposits WHERE user_id = $1 AND status = 'paid' ORDER BY id DESC LIMIT 1",
    [userId],
  );
  return rows[0];
}
