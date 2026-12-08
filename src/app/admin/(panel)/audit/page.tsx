import { Suspense } from "react";
import { AuditView } from "@/features/audit/components/audit-view";
import { PanelSkeleton } from "@/shared/ui/panel";

export default function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <AuditView searchParams={searchParams} />
    </Suspense>
  );
}
