import { Suspense } from "react";
import { SettingsView } from "@/features/settings/components/settings-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function SettingsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <SettingsView />
    </Suspense>
  );
}
