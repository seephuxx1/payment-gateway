import type { Metadata } from "next";
import { Suspense } from "react";
import { ApiDocsView } from "@/features/api-docs";
import { PanelSkeleton } from "@/shared/ui/panel";

export const metadata: Metadata = { title: "API Docs — Payment Gateway" };

export default function DocsPage() {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <ApiDocsView />
    </Suspense>
  );
}
