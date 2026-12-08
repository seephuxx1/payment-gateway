import { Suspense } from "react";
import { PlatformView } from "@/features/merchants/components/platform-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function PlatformPage() {
  return (
    <Suspense
      fallback={
        <div className="p-10">
          <PanelSkeleton />
        </div>
      }
    >
      <PlatformView />
    </Suspense>
  );
}
