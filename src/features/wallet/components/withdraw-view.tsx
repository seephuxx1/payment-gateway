import { notFound, redirect } from "next/navigation";
import { shopRoutes } from "@/config/constants";
import { getCustomerId } from "@/features/auth/services/customer-session.service";
import { getMerchantBySlug } from "@/features/merchants";
import { getUser } from "@/features/users";
import { listIncomingForReceiver, listUserWithdrawals, pooledProgress } from "@/features/withdrawals";
import { WithdrawForm, type WithdrawRow } from "./withdraw-form";

export async function WithdrawView({ slug }: { slug: string }) {
  const merchant = await getMerchantBySlug(slug);
  if (!merchant || merchant.status !== "active") notFound();

  const customerId = await getCustomerId();
  const user = customerId === null ? undefined : await getUser(merchant.id, customerId);
  if (!user) redirect(shopRoutes(slug).login);
  if (!merchant.withdraw_enabled) redirect(shopRoutes(slug).wallet);

  const [withdrawals, incoming] = await Promise.all([
    listUserWithdrawals(merchant.id, user.id, 10),
    listIncomingForReceiver(merchant.id, user.id),
  ]);
  const progress = new Map(
    await Promise.all(
      withdrawals
        .filter((w) => w.pooled_at !== null && w.status === "approved")
        .map(async (w) => [w.id, await pooledProgress(w.id)] as const),
    ),
  );
  const rows: WithdrawRow[] = withdrawals.map((w) => ({
    receivedSatang: progress.get(w.id)?.receivedSatang ?? null,
    id: w.id,
    amountSatang: w.amount_satang,
    netSatang: w.net_satang,
    status: w.status,
    requestedAt: w.requested_at,
    rejectReason: w.reject_reason,
  }));

  return (
    <WithdrawForm
      slug={slug}
      balanceSatang={user.balance_satang}
      blocked={Boolean(user.blocked_at)}
      destination={{
        bank: user.bank,
        accountTail: user.account_no.slice(-4),
        name: `${user.first_name} ${user.last_name}`,
      }}
      limits={{ minSatang: merchant.min_withdraw_satang, maxSatang: merchant.max_withdraw_satang }}
      feeRule={{ bps: merchant.withdraw_fee_bps, fixedSatang: merchant.withdraw_fee_fixed_satang }}
      rows={rows}
      incoming={incoming.map((c) => ({
        id: c.id,
        payer: `${c.first_name} ${c.last_name}`,
        amountSatang: c.amount_satang,
        createdAt: c.created_at,
      }))}
    />
  );
}
