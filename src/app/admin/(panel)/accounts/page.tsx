import { Suspense } from "react";
import { AccountsView } from "@/features/receivers/components/accounts-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function AccountsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <AccountsView />
    </Suspense>
  );
}
