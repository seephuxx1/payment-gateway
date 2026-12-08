import type { PoolClient } from "pg";
import { DIRECT_MATCH_KEY, MONEY_LOCK_ID, SENDER_MATCH_BANKS } from "@/config/constants";
import { dispatchCallbacks } from "@/features/callbacks";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import { readReceiver } from "@/features/settings/services/receiver.service";
import { transaction } from "@/shared/db";
import type { BankEventStatus } from "../models/bank-event.model";
import type { BankEventInput, BankSender } from "../requests/bank-webhook.request";
import type { BankEventResult } from "../responses/bank-event.response";
import { senderMatches } from "./sender-match.service";
import { maskMatchesAccount, parseBankMessage } from "./bank-message-parser.service";

interface SenderIdentityRow {
  first_name: string;
  last_name: string;
  user_bank: string;
  account_no: string;
}

const DUPLICATE: BankEventResult = { result: "duplicate" };

export async function processBankEvent(merchantId: number, input: BankEventInput): Promise<BankEventResult> {
  const result = await recordBankEvent(merchantId, input);
  if (result.result === "matched") void dispatchCallbacks(result.depositId).catch(() => undefined);
  return result;
}

async function findDirectCreditUser(
  client: PoolClient,
  merchantId: number,
  sender: BankSender,
): Promise<number | "ambiguous" | null> {
  const tail = (sender.accountMask ?? "").replace(/\D/g, "").slice(-4);
  if (tail.length < 3) return null;
  const { rows } = await client.query<{
    id: number;
    first_name: string;
    last_name: string;
    bank: string;
    account_no: string;
  }>(
    `SELECT id, first_name, last_name, bank, account_no FROM users
     WHERE merchant_id = $1 AND right(account_no, $2) = $3`,
    [merchantId, tail.length, tail],
  );
  const matches = rows.filter((row) =>
    senderMatches(
      { firstName: row.first_name, lastName: row.last_name, bank: row.bank, accountNo: row.account_no },
      sender,
    ),
  );
  if (matches.length > 1) return "ambiguous";
  return matches[0]?.id ?? null;
}

function recordBankEvent(merchantId: number, input: BankEventInput): Promise<BankEventResult> {
  const parsed = parseBankMessage(input.text);
  const rawText = input.sender
    ? `${input.text} | ผู้โอน: ${input.sender.name} ${input.sender.bank ?? ""} ${input.sender.accountMask ?? ""}`.trim()
    : input.text;

  return transaction(async (client: PoolClient): Promise<BankEventResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, merchantId]);
    const now = Date.now();

    const recordEvent = async (
      kind: string,
      amount: number,
      status: BankEventStatus,
      note: string | null,
      depositId: number | null,
    ): Promise<boolean> => {
      const inserted = await client.query(
        `INSERT INTO bank_events
           (merchant_id, event_id, kind, amount_satang, raw_text, received_at, status, note, deposit_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (merchant_id, event_id) DO UPDATE
           SET kind = EXCLUDED.kind, amount_satang = EXCLUDED.amount_satang, raw_text = EXCLUDED.raw_text,
               status = EXCLUDED.status, note = EXCLUDED.note, deposit_id = EXCLUDED.deposit_id
           WHERE bank_events.status = 'unmatched'`,
        [merchantId, input.eventId, kind, amount, rawText, now, status, note, depositId],
      );
      return (inserted.rowCount ?? 0) > 0;
    };

    if (!parsed) {
      return (await recordEvent("unknown", 0, "ignored", "parse_failed", null)) ? { result: "unparsed" } : DUPLICATE;
    }

    if (parsed.kind !== "deposit") {
      return (await recordEvent(parsed.kind, parsed.amountSatang, "ignored", "not_a_deposit", null))
        ? { result: "ignored", reason: "not_a_deposit" }
        : DUPLICATE;
    }

    const receiver = await readReceiver((text, params) => client.query(text, params), merchantId);
    if (receiver && !maskMatchesAccount(parsed.accountMask, receiver.accountNo)) {
      return (await recordEvent("deposit", parsed.amountSatang, "ignored", "wrong_account", null))
        ? { result: "ignored", reason: "wrong_account" }
        : DUPLICATE;
    }

    const { rows } = await client.query<DepositRow & SenderIdentityRow>(
      `SELECT d.*, u.first_name, u.last_name, u.bank AS user_bank, u.account_no
       FROM deposits d JOIN users u ON u.id = d.user_id
       WHERE d.merchant_id = $1 AND d.status = 'pending' AND d.amount_satang = $2 AND d.expires_at >= $3
       ORDER BY d.id
       FOR UPDATE OF d`,
      [merchantId, parsed.amountSatang, now],
    );

    const bySender = input.sender
      ? rows.find(
          (row) =>
            row.match_key !== null &&
            senderMatches(
              { firstName: row.first_name, lastName: row.last_name, bank: row.user_bank, accountNo: row.account_no },
              input.sender!,
            ),
        )
      : undefined;
    const deposit = bySender ?? rows.find((row) => row.match_key === null);

    if (!deposit) {
      const directMode = Boolean(input.sender && receiver && SENDER_MATCH_BANKS.includes(receiver.bank));
      if (rows.length === 0 && input.sender && directMode) {
        const direct = await findDirectCreditUser(client, merchantId, input.sender);
        if (direct === "ambiguous") {
          return (await recordEvent("deposit", parsed.amountSatang, "unmatched", "ambiguous_sender", null))
            ? { result: "unmatched", reason: "ambiguous_sender" }
            : DUPLICATE;
        }
        if (direct) {
          if (!(await recordEvent("deposit", parsed.amountSatang, "matched", null, null))) return DUPLICATE;
          const created = await client.query<{ id: number }>(
            `INSERT INTO deposits
               (merchant_id, user_id, base_satang, amount_satang, status, created_at, expires_at, paid_at, match_key)
             VALUES ($1, $2, $3, $3, 'paid', $4::bigint, $4::bigint, $4::bigint, $5) RETURNING id`,
            [merchantId, direct, parsed.amountSatang, now, DIRECT_MATCH_KEY],
          );
          const depositId = created.rows[0].id;
          await client.query("UPDATE bank_events SET deposit_id = $1 WHERE merchant_id = $2 AND event_id = $3", [
            depositId,
            merchantId,
            input.eventId,
          ]);
          await client.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
            parsed.amountSatang,
            direct,
          ]);
          await client.query(
            `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, deposit_id, created_at)
             VALUES ($1, $2, $3, 'deposit', $4, $5)`,
            [merchantId, direct, parsed.amountSatang, depositId, now],
          );
          return { result: "matched", depositId, userId: direct, creditedSatang: parsed.amountSatang };
        }
      }

      const reason =
        rows.length > 0 ? "sender_mismatch" : input.sender && directMode ? "sender_unknown" : "no_pending_deposit";
      return (await recordEvent("deposit", parsed.amountSatang, "unmatched", reason, null))
        ? { result: "unmatched", reason }
        : DUPLICATE;
    }

    if (!(await recordEvent("deposit", parsed.amountSatang, "matched", null, deposit.id))) return DUPLICATE;

    await client.query(
      `UPDATE deposits SET status = 'paid', paid_at = $1::bigint,
         callback_state = CASE WHEN callback_url IS NULL THEN NULL ELSE 'pending' END,
         callback_next_at = CASE WHEN callback_url IS NULL THEN NULL ELSE $1::bigint END
       WHERE id = $2`,
      [now, deposit.id],
    );
    await client.query("UPDATE users SET balance_satang = balance_satang + $1 WHERE id = $2", [
      parsed.amountSatang,
      deposit.user_id,
    ]);
    await client.query(
      `INSERT INTO ledger (merchant_id, user_id, delta_satang, reason, deposit_id, created_at)
       VALUES ($1, $2, $3, 'deposit', $4, $5)`,
      [merchantId, deposit.user_id, parsed.amountSatang, deposit.id, now],
    );

    return {
      result: "matched",
      depositId: deposit.id,
      userId: deposit.user_id,
      creditedSatang: parsed.amountSatang,
    };
  });
}
