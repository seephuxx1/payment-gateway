import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WithdrawalDetailView } from "@/features/withdrawals/components/withdrawal-detail-view";
import { PanelSkeleton } from "@/shared/ui/panel";

type DetailParams = { params: Promise<{ id: string }> };

export default function WithdrawalDetailPage({ params }: DetailParams) {
  return (
    <Suspense fallback={<PanelSkeleton />}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: DetailParams) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <WithdrawalDetailView id={id} />;
}
