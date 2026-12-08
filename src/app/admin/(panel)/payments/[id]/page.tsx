import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PaymentDetailView } from "@/features/payments/components/payment-detail-view";
import { PanelSkeleton } from "@/shared/ui/panel";

type DetailParams = { params: Promise<{ id: string }> };

export default function PaymentDetailPage({ params }: DetailParams) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: DetailParams) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <PaymentDetailView id={id} />;
}
