import type { PoolClient } from "pg";
import { DIRECT_MATCH_KEY, MONEY_LOCK_ID, SENDER_MATCH_BANKS } from "@/config/constants";
import { recordAudit, SYSTEM_ACTOR } from "@/features/audit";
import type { DepositRow } from "@/features/deposits/models/deposit.model";
import { readReceiverAny } from "@/features/receivers/services/receiver.service";
import { emitDepositPaid, emitEvent } from "@/features/webhooks";
import { transaction } from "@/shared/db";
import { computeFee } from "@/shared/utils/fee";
import { formatSatang } from "@/shared/utils/money";
import type { BankEventStatus } from "../models/bank-event.model";
import type { BankEventInput, BankSender } from "../requests/bank-webhook.request";
import type { BankEventResult } from "../responses/bank-event.response";
import { maskMatchesAccount, parseBankMessage } from "./bank-message-parser.service";
import { storeWithdrawalSlipSafely } from "@/features/slips/services/slip.service";
import { aliasToLearn, senderMatches } from "./sender-match.service";

interface SenderIdentityRow {
  first_name: string;
  last_name: string;
  user_bank: string;
  account_no: string;
  sender_alias: string | null;
}

interface WithdrawalRow {
  id: number;
  user_id: number;
  net_satang: number;
  dest_bank: string;
  dest_account_no: string;
  dest_account_name: string;
}

/** Bank and server clocks may disagree a little. */
const CLOCK_SLACK_MS = 2 * 60_000;
/** A bank message can show up slightly after the deposit it pays has expired. */
const LATE_NOTICE_MS = 30_000;
const DUPLICATE: BankEventResult = { result: "duplicate" };

export async function processBankEvent(
  merchantId: number,
  receiverId: number,
  input: BankEventInput,
): Promise<BankEventResult> {
  const result = await recordBankEvent(merchantId, receiverId, input);

  if (result.result === "matched") {
    void emitDepositPaid(merchantId, result.depositId).catch(() => undefined);
    void recordAudit({
      merchantId,
      actor: SYSTEM_ACTOR,
      action: "deposit.paid",
      summary: `จับคู่เงินเข้า ฿${formatSatang(result.creditedSatang)} กับรายการ DP-${String(result.depositId).padStart(6, "0")}`,
      targetType: "deposit",
      targetId: result.depositId,
    });
  } else if (result.result === "withdrawal_paid") {
    await storeWithdrawalSlipSafely(merchantId, result.withdrawalId);
    void emitEvent(
      merchantId,
      "withdrawal.paid",
      {
        withdrawalId: result.withdrawalId,
        userId: result.userId,
        netAmount: formatSatang(result.netSatang),
        via: "auto",
      },
      { refType: "withdrawal", refId: result.withdrawalId },
    ).catch(() => undefined);
    void recordAudit({
      merchantId,
      actor: SYSTEM_ACTOR,
      action: "withdrawal.paid",
      summary: `ยืนยันการโอนถอน ฿${formatSatang(result.netSatang)} อัตโนมัติจากข้อความเงินออก (WD-${String(result.withdrawalId).padStart(6, "0")})`,
      targetType: "withdrawal",
      targetId: result.withdrawalId,
    });
  }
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
    sender_alias: string | null;
  }>(
    `SELECT id, first_name, last_name, bank, account_no, sender_alias FROM users
     WHERE merchant_id = $1 AND blocked_at IS NULL AND right(account_no, $2) = $3`,
    [merchantId, tail.length, tail],
  );
  const matches = rows.filter((row) =>
    senderMatches(
      {
        firstName: row.first_name,
        lastName: row.last_name,
        bank: row.bank,
        accountNo: row.account_no,
        senderAlias: row.sender_alias,
      },
      sender,
    ),
  );
  if (matches.length > 1) return "ambiguous";
  const match = matches[0];
  if (match) await learnAlias(client, match, sender.name);
  return match?.id ?? null;
}

/** Remembers how the bank spells a customer's name so later transfers can be checked by name too. */
async function learnAlias(
  client: PoolClient,
  user: {
    id: number;
    first_name: string;
    last_name: string;
    bank: string;
    account_no: string;
    sender_alias: string | null;
  },
  senderName: string,
): Promise<void> {
  const alias = aliasToLearn(
    {
      firstName: user.first_name,
      lastName: user.last_name,
      bank: user.bank,
      accountNo: user.account_no,
      senderAlias: user.sender_alias,
    },
    senderName,
  );
  if (alias)
    await client.query("UPDATE users SET sender_alias = $1 WHERE id = $2 AND sender_alias IS NULL", [alias, user.id]);
}

function describePerson(label: string, person?: BankSender): string {
  return person ? ` | ${label}: ${person.name} ${person.bank ?? ""} ${person.accountMask ?? ""}`.trimEnd() : "";
}

function splitName(full: string): { firstName: string; lastName: string } {
  const [firstName = "", ...rest] = full.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
}

function recordBankEvent(merchantId: number, receiverId: number, input: BankEventInput): Promise<BankEventResult> {
  const parsed = parseBankMessage(input.text);
  const rawText = `${input.text}${describePerson("ผู้โอน", input.sender)}${describePerson("ผู้รับ", input.recipient)}`;

  return transaction(async (client: PoolClient): Promise<BankEventResult> => {
    await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [MONEY_LOCK_ID, merchantId]);
    const now = Date.now();
    // A message read late is judged by when it was written, never by when it was read.
    const at =
      input.occurredAt && input.occurredAt > 0 && input.occurredAt <= now + CLOCK_SLACK_MS ? input.occurredAt : now;

    const receiver = await readReceiverAny((text, params) => client.query(text, params), merchantId, receiverId);
    if (!receiver) return { result: "ignored", reason: "receiver_not_found" };

    const recordEvent = async (
      kind: string,
      amount: number,
      status: BankEventStatus,
      note: string | null,
      depositId: number | null,
    ): Promise<boolean> => {
      const inserted = await client.query(
        `INSERT INTO bank_events
           (merchant_id, receiver_id, event_id, kind, amount_satang, raw_text, received_at, status, note, deposit_id,
            sender_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (merchant_id, event_id) DO UPDATE
           SET kind = EXCLUDED.kind, amount_satang = EXCLUDED.amount_satang, raw_text = EXCLUDED.raw_text,
               status = EXCLUDED.status, note = EXCLUDED.note, deposit_id = EXCLUDED.deposit_id,
               receiver_id = EXCLUDED.receiver_id
           WHERE bank_events.status = 'unmatched'`,
        [
          merchantId,
          receiverId,
          input.eventId,
          kind,
          amount,
          rawText,
          at,
          status,
          note,
          depositId,
          input.sender?.name ?? null,
        ],
      );
      return (inserted.rowCount ?? 0) > 0;
    };

    if (!parsed) {
      return (await recordEvent("unknown", 0, "ignored", "parse_failed", null)) ? { result: "unparsed" } : DUPLICATE;
    }

    if (!maskMatchesAccount(parsed.accountMask, receiver.accountNo)) {
      return (await recordEvent(parsed.kind, parsed.amountSatang, "ignored", "wrong_account", null))
        ? { result: "ignored", reason: "wrong_account" }
        : DUPLICATE;
    }

    if (parsed.kind !== "deposit") {
      const { rows: approved } = await client.query<WithdrawalRow>(
        `SELECT id, user_id, net_satang, dest_bank, dest_account_no, dest_account_name FROM withdrawals
         WHERE merchant_id = $1 AND status = 'approved' AND net_satang = $2 AND pooled_at IS NULL
           AND COALESCE(decided_at, requested_at) <= $3::bigint
         ORDER BY id FOR UPDATE`,
        [merchantId, parsed.amountSatang, at + CLOCK_SLACK_MS],
      );
      const candidates = input.recipient
        ? approved.filter((row) =>
            senderMatches(
              { ...splitName(row.dest_account_name), bank: row.dest_bank, accountNo: row.dest_account_no },
              input.recipient!,
            ),
          )
        : approved;

      if (candidates.length === 1) {
        const withdrawal = candidates[0];
        if (!(await recordEvent("withdrawal", parsed.amountSatang, "matched", "withdrawal_auto", null)))
          return DUPLICATE;
        await client.query(
          `UPDATE withdrawals SET status = 'paid', paid_via = 'auto', paid_at = $2,
             bank_event_id = (SELECT id FROM bank_events WHERE merchant_id = $3 AND event_id = $4)
           WHERE id = $1`,
          [withdrawal.id, now, merchantId, input.eventId],
        );
        return {
          result: "withdrawal_paid",
          withdrawalId: withdrawal.id,
          userId: withdrawal.user_id,
          netSatang: withdrawal.net_satang,
        };
      }
      if (candidates.length > 1) {
        return (await recordEvent("withdrawal", parsed.amountSatang, "unmatched", "ambiguous_withdrawal", null))
          ? { result: "unmatched", reason: "ambiguous_withdrawal" }
          : DUPLICATE;
      }
      return (await recordEvent(parsed.kind, parsed.amountSatang, "ignored", "not_a_deposit", null))
        ? { result: "ignored", reason: "not_a_deposit" }
        : DUPLICATE;
    }

    const { rows } = await client.query<DepositRow & SenderIdentityRow>(
      `SELECT d.*, u.first_name, u.last_name, u.bank AS user_bank, u.account_no, u.sender_alias
       FROM deposits d JOIN users u ON u.id = d.user_id
       WHERE d.merchant_id = $1 AND d.receiver_id = $2 AND d.status IN ('pending', 'expired')
         AND d.amount_satang = $3
         AND d.created_at <= $4::bigint + $5::bigint AND d.expires_at + $6::bigint >= $4::bigint
       ORDER BY (d.expires_at >= $4::bigint) DESC, d.id
       FOR UPDATE OF d`,
      [merchantId, receiverId, parsed.amountSatang, at, CLOCK_SLACK_MS, LATE_NOTICE_MS],
    );

    const bySender = input.sender
      ? rows.find(
          (row) =>
            row.match_key !== null &&
            senderMatches(
              {
                firstName: row.first_name,
                lastName: row.last_name,
                bank: row.user_bank,
                accountNo: row.account_no,
                senderAlias: row.sender_alias,
              },
              input.sender!,
            ),
        )
      : undefined;
    const deposit = bySender ?? rows.find((row) => row.match_key === null);
    if (bySender && input.sender) {
      await learnAlias(
        client,
        {
          id: bySender.user_id,
          first_name: bySender.first_name,
          last_name: bySender.last_name,
          bank: bySender.user_bank,
          account_no: bySender.account_no,
          sender_alias: bySender.sender_alias,
        },
        input.sender.name,
      );
    }

    const fee = await client.query<{ fee_bps: number; fee_fixed_satang: number }>(
      "SELECT fee_bps, fee_fixed_satang FROM merchants WHERE id = $1",
      [merchantId],
    );
    const platformFee = computeFee(parsed.amountSatang, fee.rows[0]?.fee_bps ?? 0, fee.rows[0]?.fee_fixed_satang ?? 0);

    if (!deposit) {
      const directMode = Boolean(input.sender && SENDER_MATCH_BANKS.includes(receiver.bank));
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
               (merchant_id, receiver_id, user_id, base_satang, amount_satang, status, created_at, expires_at, paid_at,
                match_key, platform_fee_satang)
             VALUES ($1, $2, $3, $4, $4, 'paid', $5::bigint, $5::bigint, $5::bigint, $6, $7) RETURNING id`,
            [merchantId, receiverId, direct, parsed.amountSatang, now, DIRECT_MATCH_KEY, platformFee],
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
      `UPDATE deposits SET status = 'paid', paid_at = $1::bigint, platform_fee_satang = $3 WHERE id = $2`,
      [now, deposit.id, platformFee],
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
