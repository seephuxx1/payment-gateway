import { Suspense } from "react";
import { SlipsView } from "@/features/slips/components/slips-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function SlipsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <SlipsView />
    </Suspense>
  );
}
