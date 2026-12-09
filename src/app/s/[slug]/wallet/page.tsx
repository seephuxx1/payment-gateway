import { Suspense } from "react";
import { requireActiveShop } from "@/features/merchants";
import { WalletSkeleton } from "@/features/wallet/components/wallet-skeleton";
import { WalletView } from "@/features/wallet/components/wallet-view";
import { CustomerPortalShell } from "@/features/auth/components/customer-portal-shell";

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
    <CustomerPortalShell shop={shop}>
      <Suspense fallback={<WalletSkeleton />}>
        <WalletView slug={shop.slug} mode={mode} />
      </Suspense>
    </CustomerPortalShell>
  );
}
