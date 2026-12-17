import { Suspense } from "react";
import { SandboxView } from "@/features/sandbox/components/sandbox-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function Page() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <SandboxView />
    </Suspense>
  );
}
