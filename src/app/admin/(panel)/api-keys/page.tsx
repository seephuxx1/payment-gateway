import { Suspense } from "react";
import { ApiKeysView } from "@/features/merchants/components/api-keys-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function ApiKeysPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ApiKeysView />
    </Suspense>
  );
}
