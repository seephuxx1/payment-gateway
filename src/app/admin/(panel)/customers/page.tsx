import { Suspense } from "react";
import { CustomersView } from "@/features/customers/components/customers-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <CustomersView searchParams={searchParams} />
    </Suspense>
  );
}
