import { Suspense } from "react";
import { WebhooksView } from "@/features/webhooks/components/webhooks-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function WebhooksPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <WebhooksView />
    </Suspense>
  );
}
