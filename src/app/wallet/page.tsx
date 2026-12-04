import { Suspense } from "react";
import { WalletSkeleton } from "@/features/wallet/components/wallet-skeleton";
import { WalletView } from "@/features/wallet/components/wallet-view";
import { CustomerShell } from "@/shared/ui/customer-shell";

export default function WalletPage() {
  return (
    <CustomerShell>
      <Suspense fallback={<WalletSkeleton />}>
        <WalletView />
      </Suspense>
    </CustomerShell>
  );
}
