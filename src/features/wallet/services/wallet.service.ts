import { HISTORY_ROW_LIMIT, SENDER_MATCH_BANKS } from "@/config/constants";
import {
  depositMatchBy,
  getActiveDeposit,
  getLatestPaidDeposit,
  listUserDeposits,
  type DepositRow,
} from "@/features/deposits";
import type { MerchantRow } from "@/features/merchants";
import { listReceivers } from "@/features/receivers/services/receiver.service";
import { query } from "@/shared/db";
import type { UserRow } from "@/features/users";
import { listUserWithdrawals, WITHDRAWAL_STATUS_LABEL, type WithdrawalRow } from "@/features/withdrawals";
import type { DepositStatus } from "@/features/deposits";
import type { HistoryTone, ReceiverInfo, WalletFlowProps, WalletHistoryItem } from "../models/wallet.model";

const DEPOSIT_LABEL: Record<DepositStatus, { label: string; tone: HistoryTone }> = {
  paid: { label: "สำเร็จ", tone: "green" },
  pending: { label: "รอโอน", tone: "amber" },
  expired: { label: "หมดอายุ", tone: "slate" },
  cancelled: { label: "ยกเลิก", tone: "slate" },
};

const WITHDRAWAL_TONE: Record<WithdrawalRow["status"], HistoryTone> = {
  pending: "amber",
  approved: "amber",
  paid: "green",
  rejected: "rose",
  cancelled: "slate",
};

function isDirectReceiver(bank: string): boolean {
  return SENDER_MATCH_BANKS.includes(bank);
}

export function toReceiverInfo(receiver: {
  id: number;
  label: string;
  bank: string;
  accountNo: string;
  accountName: string;
}): ReceiverInfo {
  return {
    id: receiver.id,
    label: receiver.label,
    bank: receiver.bank,
    accountNo: receiver.accountNo,
    accountName: receiver.accountName,
  };
}

function buildHistory(deposits: DepositRow[], withdrawals: WithdrawalRow[], now: number): WalletHistoryItem[] {
  const items: WalletHistoryItem[] = [
    ...deposits.map((deposit): WalletHistoryItem => {
      const status = deposit.status === "pending" && deposit.expires_at < now ? "expired" : deposit.status;
      return {
        key: `d${deposit.id}`,
        title: "ฝากเงิน",
        label: DEPOSIT_LABEL[status].label,
        tone: DEPOSIT_LABEL[status].tone,
        sign: "+",
        amountSatang: deposit.amount_satang,
        createdAt: deposit.created_at,
      };
    }),
    ...withdrawals.map((withdrawal): WalletHistoryItem => ({
      key: `w${withdrawal.id}`,
      title: "ถอนเครดิต",
      label: WITHDRAWAL_STATUS_LABEL[withdrawal.status],
      tone: WITHDRAWAL_TONE[withdrawal.status],
      sign: "-",
      amountSatang: withdrawal.amount_satang,
      createdAt: withdrawal.requested_at,
    })),
  ];
  return items.sort((a, b) => b.createdAt - a.createdAt).slice(0, HISTORY_ROW_LIMIT * 2);
}

async function pooledReceiver(withdrawalId: number): Promise<ReceiverInfo | undefined> {
  const { rows } = await query<{ dest_bank: string; dest_account_no: string; dest_account_name: string }>(
    "SELECT dest_bank, dest_account_no, dest_account_name FROM withdrawals WHERE id = $1 AND status = 'approved'",
    [withdrawalId],
  );
  const row = rows[0];
  return row
    ? {
        id: 0,
        label: "บัญชีผู้รับ",
        bank: row.dest_bank,
        accountNo: row.dest_account_no,
        accountName: row.dest_account_name,
      }
    : undefined;
}

export interface WalletData extends Omit<WalletFlowProps, "modeSwitch"> {
  hasDirect: boolean;
  hasAmount: boolean;
  directReceivers: ReceiverInfo[];
  amountReceivers: ReceiverInfo[];
}

export async function loadWallet(merchant: MerchantRow, user: UserRow, showSimulate: boolean): Promise<WalletData> {
  const [receivers, active, deposits, withdrawals, latestPaid] = await Promise.all([
    listReceivers(merchant.id, { activeOnly: true }),
    getActiveDeposit(merchant.id, user.id),
    listUserDeposits(merchant.id, user.id, HISTORY_ROW_LIMIT),
    listUserWithdrawals(merchant.id, user.id, HISTORY_ROW_LIMIT),
    getLatestPaidDeposit(merchant.id, user.id),
  ]);

  const all = receivers.map(toReceiverInfo);
  const directReceivers = all.filter((receiver) => isDirectReceiver(receiver.bank));
  const amountReceivers = all.filter((receiver) => !isDirectReceiver(receiver.bank));
  const activeReceiver = active?.receiver_id ? all.find((receiver) => receiver.id === active.receiver_id) : undefined;
  const activePooled = active?.payout_id ? await pooledReceiver(active.payout_id) : undefined;

  return {
    shopSlug: merchant.slug,
    user: {
      name: `${user.first_name} ${user.last_name}`,
      username: user.username,
      bank: user.bank,
      accountTail: user.account_no.slice(-4),
      balanceSatang: user.balance_satang,
      blocked: Boolean(user.blocked_at),
    },
    receivers: all,
    initialDeposit:
      active && (activeReceiver || activePooled)
        ? {
            id: active.id,
            payAmountSatang: active.amount_satang,
            expiresAt: active.expires_at,
            matchBy: depositMatchBy(active),
            pooled: Boolean(activePooled),
            receiver: (activePooled ?? activeReceiver)!,
          }
        : null,
    history: buildHistory(deposits, withdrawals, Date.now()),
    showSimulate,
    lastPaidDepositId: latestPaid?.id ?? null,
    withdrawEnabled: merchant.withdraw_enabled,
    hasDirect: directReceivers.length > 0,
    hasAmount: amountReceivers.length > 0,
    directReceivers,
    amountReceivers,
  };
}
