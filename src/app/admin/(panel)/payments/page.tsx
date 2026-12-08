import { Suspense } from "react";
import { PaymentsView } from "@/features/payments/components/payments-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <PaymentsView searchParams={searchParams} />
    </Suspense>
  );
}
