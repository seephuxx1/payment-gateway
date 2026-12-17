import { MONEY_LOCK_ID } from "@/config/constants";
import type { AuditActor } from "@/features/audit";
import { processBankEvent } from "@/features/bank-events";
import { adjustBalance } from "@/features/customers/services/customer.service";
import { getDeposit } from "@/features/deposits";
import { newWebhookSecret, type MerchantRow } from "@/features/merchants";
import { createReceiver, getReceiverById } from "@/features/receivers/services/receiver.service";
import { getUser } from "@/features/users";
import { query, transaction } from "@/shared/db";
import { formatSatang } from "@/shared/utils/money";

export const SANDBOX_ACTOR: AuditActor = { type: "api", name: "Sandbox" };

export const isSandbox = (merchant: Pick<MerchantRow, "sandbox_of">): boolean => merchant.sandbox_of !== null;

export async function getSandbox(parentId: number): Promise<MerchantRow | undefined> {
  const { rows } = await query<MerchantRow>("SELECT * FROM merchants WHERE sandbox_of = $1", [parentId]);
  return rows[0];
}

/**
 * The test twin of a shop: a separate merchant row with its own users, deposits, withdrawals, keys and webhooks, so
 * nothing a test key does can touch live data. Created on first use.
 */
export async function ensureSandbox(parent: MerchantRow): Promise<MerchantRow> {
  const existing = await getSandbox(parent.id);
  if (existing) return existing;

  const created = await query<MerchantRow>(
    `INSERT INTO merchants
       (slug, name, email, password_hash, webhook_secret, status, created_at, sandbox_of, withdraw_enabled,
        min_withdraw_satang, max_withdraw_satang)
     VALUES ($1, $2, $3, '!', $4, 'active', $5, $6, TRUE, 100, 5000000)
     ON CONFLICT DO NOTHING RETURNING *`,
    [
      `sandbox-${parent.id}`,
      `${parent.name} (ทดสอบ)`,
      `sandbox-${parent.id}@sandbox.invalid`,
      newWebhookSecret(),
      Date.now(),
      parent.id,
    ],
  );
  const sandbox = created.rows[0] ?? (await getSandbox(parent.id))!;
  if (created.rows[0]) {
    await createReceiver(sandbox.id, {
      label: "บัญชีทดสอบ",
      bank: "KBANK",
      accountNo: `999${String(parent.id).padStart(7, "0")}`,
      accountName: "SANDBOX ACCOUNT",
    });
  }
  return sandbox;
}

export type SandboxError =
  "not_found" | "not_pending" | "no_receiver" | "invalid_amount" | "invalid_state" | "insufficient_balance";

/** Pretends the customer paid a pending test deposit: the same bank message path real money takes. */
export async function simulateDepositPaid(
  sandbox: MerchantRow,
  depositId: number,
): Promise<{ ok: true } | { ok: false; error: SandboxError }> {
  const deposit = await getDeposit(sandbox.id, depositId);
  if (!deposit) return { ok: false, error: "not_found" };
  if (deposit.status !== "pending") return { ok: false, error: "not_pending" };
  const receiver = deposit.receiver_id ? await getReceiverById(sandbox.id, deposit.receiver_id) : null;
  const user = await getUser(sandbox.id, deposit.user_id);
  if (!receiver || !user) return { ok: false, error: "no_receiver" };

  const result = await processBankEvent(sandbox.id, receiver.id, {
    eventId: `sbx-${depositId}-${Date.now()}`,
    text: `บัญชีหลัก(xxx-x-x${receiver.accountNo.slice(5, 9)}-x) ฝาก/รับเงิน ${formatSatang(deposit.amount_satang)} บาท (รับโอนเงิน)`,
    sender: {
      name: `${user.first_name} ${user.last_name}`,
      bank: user.bank,
      accountMask: `XX${user.account_no.slice(-4)}`,
    },
  });
  return result.result === "matched" ? { ok: true } : { ok: false, error: "not_pending" };
}

/** Gives a test customer credit without a deposit, so withdrawals can be tried. */
export async function creditTestUser(
  sandbox: MerchantRow,
  userId: number,
  amountSatang: number,
): Promise<{ ok: true; balanceSatang: number } | { ok: false; error: SandboxError }> {
  if (!Number.isInteger(amountSatang) || amountSatang <= 0 || amountSatang > 100_000_000) {
    return { ok: false, error: "invalid_amount" };
  }
  const result = await adjustBalance(sandbox.id, userId, amountSatang, "เติมเครดิตทดสอบ (sandbox)", SANDBOX_ACTOR);
  return result.ok ? result : { ok: false, error: "not_found" };
}

/** Deletes every test user, deposit, withdrawal and delivery. Keys, the test receiver and webhook endpoints stay. */
export function resetSandbox(sandbox: MerchantRow): Promise<void> {
  if (!isSandbox(sandbox)) throw new Error("not a sandbox");
  return transaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, sandbox.id]);
    for (const table of ["webhook_deliveries", "ledger", "withdrawals", "bank_events", "deposits", "users"]) {
      await client.query(`DELETE FROM ${table} WHERE merchant_id = $1`, [sandbox.id]);
    }
    await client.query("DELETE FROM audit_logs WHERE merchant_id = $1", [sandbox.id]);
  });
}

export interface SandboxSnapshot {
  users: { id: number; name: string; bank: string; accountNo: string; balanceSatang: number }[];
  deposits: {
    id: number;
    userName: string;
    amountSatang: number;
    status: "pending" | "paid" | "expired" | "cancelled";
    expiresAt: number;
    externalRef: string | null;
  }[];
  withdrawals: {
    id: number;
    userName: string;
    amountSatang: number;
    netSatang: number;
    status: "pending" | "approved" | "paid" | "rejected" | "cancelled";
  }[];
}

export async function snapshot(sandboxId: number): Promise<SandboxSnapshot> {
  const [users, deposits, withdrawals] = await Promise.all([
    query<{
      id: number;
      first_name: string;
      last_name: string;
      bank: string;
      account_no: string;
      balance_satang: string;
    }>(
      "SELECT id, first_name, last_name, bank, account_no, balance_satang FROM users WHERE merchant_id = $1 ORDER BY id DESC LIMIT 20",
      [sandboxId],
    ),
    query<{
      id: number;
      first_name: string;
      last_name: string;
      amount_satang: string;
      status: SandboxSnapshot["deposits"][number]["status"];
      expires_at: string;
      external_ref: string | null;
    }>(
      `SELECT d.id, u.first_name, u.last_name, d.amount_satang, d.status, d.expires_at, d.external_ref
       FROM deposits d JOIN users u ON u.id = d.user_id WHERE d.merchant_id = $1 ORDER BY d.id DESC LIMIT 20`,
      [sandboxId],
    ),
    query<{
      id: number;
      first_name: string;
      last_name: string;
      amount_satang: string;
      net_satang: string;
      status: SandboxSnapshot["withdrawals"][number]["status"];
    }>(
      `SELECT w.id, u.first_name, u.last_name, w.amount_satang, w.net_satang, w.status
       FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.merchant_id = $1 ORDER BY w.id DESC LIMIT 20`,
      [sandboxId],
    ),
  ]);
  return {
    users: users.rows.map((r) => ({
      id: r.id,
      name: `${r.first_name} ${r.last_name}`,
      bank: r.bank,
      accountNo: r.account_no,
      balanceSatang: Number(r.balance_satang),
    })),
    deposits: deposits.rows.map((r) => ({
      id: r.id,
      userName: `${r.first_name} ${r.last_name}`,
      amountSatang: Number(r.amount_satang),
      status: r.status,
      expiresAt: Number(r.expires_at),
      externalRef: r.external_ref,
    })),
    withdrawals: withdrawals.rows.map((r) => ({
      id: r.id,
      userName: `${r.first_name} ${r.last_name}`,
      amountSatang: Number(r.amount_satang),
      netSatang: Number(r.net_satang),
      status: r.status,
    })),
  };
}
