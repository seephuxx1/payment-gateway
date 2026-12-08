import { Suspense } from "react";
import { TeamView } from "@/features/team/components/team-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function TeamPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <TeamView />
    </Suspense>
  );
}
