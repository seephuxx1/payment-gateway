import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CheckoutView } from "@/features/checkout/components/checkout-view";
import { getCheckout } from "@/features/checkout/services/checkout.service";

type PayParams = { params: Promise<{ token: string }> };

export const metadata = { title: "ชำระเงิน", robots: { index: false, follow: false } };

export default function PayPage({ params }: PayParams) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: PayParams) {
  await connection();
  const data = await getCheckout((await params).token);
  if (!data) notFound();
  return <CheckoutView data={data} />;
}
