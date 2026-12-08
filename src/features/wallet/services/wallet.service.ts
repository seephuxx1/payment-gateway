import { HISTORY_ROW_LIMIT, SENDER_MATCH_BANKS } from "@/config/constants";
import { depositMatchBy, getActiveDeposit, getLatestPaidDeposit, listUserDeposits } from "@/features/deposits";
import type { MerchantRow } from "@/features/merchants";
import { getReceiver } from "@/features/settings/services/receiver.service";
import type { UserRow } from "@/features/users";
import type { WalletFlowProps } from "../models/wallet.model";

export async function loadWallet(
  merchant: MerchantRow,
  user: UserRow,
  showSimulate: boolean,
): Promise<WalletFlowProps> {
  const [receiver, active, history, latestPaid] = await Promise.all([
    getReceiver(merchant.id),
    getActiveDeposit(merchant.id, user.id),
    listUserDeposits(merchant.id, user.id, HISTORY_ROW_LIMIT),
    getLatestPaidDeposit(merchant.id, user.id),
  ]);

  return {
    shopSlug: merchant.slug,
    user: {
      name: `${user.first_name} ${user.last_name}`,
      username: user.username,
      bank: user.bank,
      accountTail: user.account_no.slice(-4),
      balanceSatang: user.balance_satang,
    },
    receiver,
    initialDeposit: active
      ? {
          id: active.id,
          payAmountSatang: active.amount_satang,
          expiresAt: active.expires_at,
          matchBy: depositMatchBy(active),
        }
      : null,
    history: history.map((deposit) => ({
      id: deposit.id,
      amountSatang: deposit.amount_satang,
      status: deposit.status,
      createdAt: deposit.created_at,
    })),
    showSimulate,
    directTopup: Boolean(receiver && SENDER_MATCH_BANKS.includes(receiver.bank)),
    lastPaidDepositId: latestPaid?.id ?? null,
  };
}
