import { Suspense } from "react";
import { ReportsView } from "@/features/reports/components/reports-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ReportsView searchParams={searchParams} />
    </Suspense>
  );
}
