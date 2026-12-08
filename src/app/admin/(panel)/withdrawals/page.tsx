import { Suspense } from "react";
import { WithdrawalsView } from "@/features/withdrawals/components/withdrawals-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function WithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <WithdrawalsView searchParams={searchParams} />
    </Suspense>
  );
}
