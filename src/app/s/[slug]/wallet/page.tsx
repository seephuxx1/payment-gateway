import { Suspense } from "react";
import { requireActiveShop } from "@/features/merchants";
import { WalletSkeleton } from "@/features/wallet/components/wallet-skeleton";
import { WalletView } from "@/features/wallet/components/wallet-view";
import { CustomerShell } from "@/shared/ui/customer-shell";

type WalletParams = { params: Promise<{ slug: string }>; searchParams: Promise<{ mode?: string }> };

export default function WalletPage(props: WalletParams) {
  return (
    <Suspense>
      <WalletContent {...props} />
    </Suspense>
  );
}

async function WalletContent({ params, searchParams }: WalletParams) {
  const shop = await requireActiveShop((await params).slug);
  const { mode } = await searchParams;
  return (
    <CustomerShell shop={shop}>
      <Suspense fallback={<WalletSkeleton />}>
        <WalletView slug={shop.slug} mode={mode} />
      </Suspense>
    </CustomerShell>
  );
}
