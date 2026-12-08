import { Suspense } from "react";
import { OverviewView } from "@/features/admin/components/overview-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; forbidden?: string }>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <OverviewView searchParams={searchParams} />
    </Suspense>
  );
}
