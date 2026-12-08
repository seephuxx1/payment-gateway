import { Suspense } from "react";
import { ReviewView } from "@/features/review/components/review-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function ReviewPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ReviewView />
    </Suspense>
  );
}
