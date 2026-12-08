import { Suspense } from "react";
import { requireActiveShop } from "@/features/merchants";
import { WalletSkeleton } from "@/features/wallet/components/wallet-skeleton";
import { WalletView } from "@/features/wallet/components/wallet-view";
import { CustomerShell } from "@/shared/ui/customer-shell";

type ShopParams = { params: Promise<{ slug: string }> };

export default function WalletPage({ params }: ShopParams) {
  return (
    <Suspense>
      <WalletContent params={params} />
    </Suspense>
  );
}

async function WalletContent({ params }: ShopParams) {
  const shop = await requireActiveShop((await params).slug);
  return (
    <CustomerShell shop={shop}>
      <Suspense fallback={<WalletSkeleton />}>
        <WalletView slug={shop.slug} />
      </Suspense>
    </CustomerShell>
  );
}
