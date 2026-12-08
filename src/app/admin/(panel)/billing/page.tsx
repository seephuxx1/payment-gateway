import { Suspense } from "react";
import { BillingView } from "@/features/accounting/components/billing-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function Page() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <BillingView />
    </Suspense>
  );
}
