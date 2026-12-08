import { Suspense, type ReactNode } from "react";
import { PanelFrame } from "@/features/admin/components/panel-frame";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="p-10">
          <PanelSkeleton />
        </div>
      }
    >
      <PanelFrame>{children}</PanelFrame>
    </Suspense>
  );
}
