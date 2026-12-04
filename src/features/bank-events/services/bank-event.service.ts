import type { PoolClient } from "pg";
import { MONEY_LOCK_ID } from "@/config/constants";
import { dispatchCallbacks } from "@/features/callbacks";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import { readReceiver } from "@/features/settings/services/receiver.service";
import { transaction } from "@/shared/db";
import type { BankEventStatus } from "../models/bank-event.model";
import type { BankEventInput } from "../requests/bank-webhook.request";
import type { BankEventResult } from "../responses/bank-event.response";
import { maskMatchesAccount, parseBankMessage } from "./bank-message-parser.service";

const DUPLICATE: BankEventResult = { result: "duplicate" };

export async function processBankEvent(input: BankEventInput): Promise<BankEventResult> {
  const result = await recordBankEvent(input);
  if (result.result === "matched") void dispatchCallbacks(result.depositId).catch(() => undefined);
  return result;
}

function recordBankEvent(input: BankEventInput): Promise<BankEventResult> {
  const parsed = parseBankMessage(input.text);

  return transaction(async (client: PoolClient): Promise<BankEventResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1)", [MONEY_LOCK_ID]);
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
           (event_id, kind, amount_satang, raw_text, received_at, status, note, deposit_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (event_id) DO NOTHING`,
        [input.eventId, kind, amount, input.text, now, status, note, depositId],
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

    const receiver = await readReceiver((text, params) => client.query(text, params));
    if (receiver && !maskMatchesAccount(parsed.accountMask, receiver.accountNo)) {
      return (await recordEvent("deposit", parsed.amountSatang, "ignored", "wrong_account", null))
        ? { result: "ignored", reason: "wrong_account" }
        : DUPLICATE;
    }

    const { rows } = await client.query<DepositRow>(
      `SELECT * FROM deposits
       WHERE status = 'pending' AND amount_satang = $1 AND expires_at >= $2
       FOR UPDATE`,
      [parsed.amountSatang, now],
    );
    const deposit = rows[0];

    if (!deposit) {
      return (await recordEvent("deposit", parsed.amountSatang, "unmatched", "no_pending_deposit", null))
        ? { result: "unmatched", reason: "no_pending_deposit" }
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
      `INSERT INTO ledger (user_id, delta_satang, reason, deposit_id, created_at)
       VALUES ($1, $2, 'deposit', $3, $4)`,
      [deposit.user_id, parsed.amountSatang, deposit.id, now],
    );

    return {
      result: "matched",
      depositId: deposit.id,
      userId: deposit.user_id,
      creditedSatang: parsed.amountSatang,
    };
  });
}
