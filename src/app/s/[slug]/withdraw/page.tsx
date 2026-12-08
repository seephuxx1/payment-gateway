import { Suspense } from "react";
import { requireActiveShop } from "@/features/merchants";
import { WalletSkeleton } from "@/features/wallet/components/wallet-skeleton";
import { WithdrawView } from "@/features/wallet/components/withdraw-view";
import { CustomerShell } from "@/shared/ui/customer-shell";

type ShopParams = { params: Promise<{ slug: string }> };

export default function WithdrawPage({ params }: ShopParams) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: ShopParams) {
  const shop = await requireActiveShop((await params).slug);
  return (
    <CustomerShell shop={shop}>
      <Suspense fallback={<WalletSkeleton />}>
        <WithdrawView slug={shop.slug} />
      </Suspense>
    </CustomerShell>
  );
}
