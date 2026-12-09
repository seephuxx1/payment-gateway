import { HISTORY_ROW_LIMIT, SENDER_MATCH_BANKS } from "@/config/constants";
import { slipVisible } from "@/features/slips/services/slip.service";
import type { SlipMode } from "@/features/merchants/models/merchant.model";
import {
  depositMatchBy,
  getActiveDeposit,
  getLatestPaidDeposit,
  listUserDeposits,
  type DepositRow,
} from "@/features/deposits";
import type { MerchantRow } from "@/features/merchants";
import { listReceivers } from "@/features/receivers/services/receiver.service";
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

function buildHistory(
  deposits: DepositRow[],
  withdrawals: WithdrawalRow[],
  now: number,
  slip: { mode: SlipMode; shopSlug: string },
): WalletHistoryItem[] {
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
        slipHref:
          deposit.status === "paid" && slipVisible(slip.mode, deposit.slip_issued_at)
            ? `/s/${slip.shopSlug}/slip/${deposit.id}`
            : null,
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
      active && activeReceiver
        ? {
            id: active.id,
            payAmountSatang: active.amount_satang,
            expiresAt: active.expires_at,
            matchBy: depositMatchBy(active),
            receiver: activeReceiver,
          }
        : null,
    history: buildHistory(deposits, withdrawals, Date.now(), { mode: merchant.slip_mode, shopSlug: merchant.slug }),
    slipEnabled: merchant.slip_mode !== "off",
    showSimulate,
    lastPaidDepositId: latestPaid?.id ?? null,
    withdrawEnabled: merchant.withdraw_enabled,
    hasDirect: directReceivers.length > 0,
    hasAmount: amountReceivers.length > 0,
    directReceivers,
    amountReceivers,
  };
}
