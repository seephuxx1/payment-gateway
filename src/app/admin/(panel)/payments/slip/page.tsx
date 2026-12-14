import { Suspense } from "react";
import { SlipCreditView } from "@/features/payments/components/slip-credit-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <SlipCreditView searchParams={searchParams} />
    </Suspense>
  );
}
