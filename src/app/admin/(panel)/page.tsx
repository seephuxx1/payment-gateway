import { Suspense } from "react";
import { OverviewView } from "@/features/admin/components/overview-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function OverviewPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <OverviewView />
    </Suspense>
  );
}
