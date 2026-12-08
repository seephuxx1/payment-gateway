import { Suspense } from "react";
import { WalletLedgerView } from "@/features/accounting/components/wallet-ledger-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <WalletLedgerView searchParams={searchParams} />
    </Suspense>
  );
}
