import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PaymentSlip } from "@/features/slips/components/payment-slip";
import { PrintButton } from "@/features/slips/components/print-button";
import { getSlipByToken } from "@/features/slips/services/slip.service";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

export const metadata = { title: "สลิปการชำระเงิน", robots: { index: false, follow: false } };

type SlipParams = { params: Promise<{ token: string }> };

export default function SlipPage({ params }: SlipParams) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: SlipParams) {
  await connection();
  const slip = await getSlipByToken((await params).token);
  if (!slip) notFound();
  return (
    <main className="relative flex min-h-screen flex-1 items-start justify-center px-4 pt-16 pb-10 sm:py-16">
      <div className="absolute top-4 right-4 z-10 print:hidden">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-[420px]">
        <PaymentSlip id="slip-print" data={slip} />
        <div className="mt-5 flex justify-center print:hidden">
          <PrintButton />
        </div>
      </div>
    </main>
  );
}
