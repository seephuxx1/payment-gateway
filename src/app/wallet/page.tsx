import { Suspense } from "react";
import { CustomerShell } from "@/components/customer-shell";
import { requireCustomerId } from "@/lib/customer-session";
import { getActiveDeposit, getReceiver, getUser, listUserDeposits } from "@/lib/services";
import { isAdmin } from "@/lib/session";
import { WalletFlow } from "./wallet-flow";
import { redirect } from "next/navigation";

export default function WalletPage() {
  return (
    <CustomerShell>
      <Suspense
        fallback={
          <div className="w-full max-w-md animate-pulse space-y-4" aria-busy>
            <div className="h-44 rounded-3xl bg-black/[0.06]" />
            <div className="h-72 rounded-3xl bg-black/[0.05]" />
          </div>
        }
      >
        <Wallet />
      </Suspense>
    </CustomerShell>
  );
}

async function Wallet() {
  const userId = await requireCustomerId();
  const [user, receiver, active, history] = await Promise.all([
    getUser(userId),
    getReceiver(),
    getActiveDeposit(userId),
    listUserDeposits(userId, 5),
  ]);
  if (!user) redirect("/login");

  const showSimulate = process.env.NODE_ENV !== "production" && (await isAdmin());

  return (
    <WalletFlow
      user={{
        name: `${user.first_name} ${user.last_name}`,
        username: user.username,
        bank: user.bank,
        accountTail: user.account_no.slice(-4),
        balanceSatang: user.balance_satang,
      }}
      receiver={receiver}
      initialDeposit={
        active ? { id: active.id, payAmountSatang: active.amount_satang, expiresAt: active.expires_at } : null
      }
      history={history.map((d) => ({
        id: d.id,
        amountSatang: d.amount_satang,
        status: d.status,
        createdAt: d.created_at,
      }))}
      showSimulate={showSimulate}
    />
  );
}
