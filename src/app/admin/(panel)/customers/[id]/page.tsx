import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CustomerDetailView } from "@/features/customers/components/customer-detail-view";
import { PanelSkeleton } from "@/shared/ui/panel";

type Params = { params: Promise<{ id: string }> };

export default function CustomerPage({ params }: Params) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: Params) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <CustomerDetailView id={id} />;
}
