import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { shopRoutes } from "@/config/constants";
import { CustomerPortalShell } from "@/features/auth/components/customer-portal-shell";
import { getCustomerId } from "@/features/auth/services/customer-session.service";
import { requireActiveShop } from "@/features/merchants";
import { PaymentSlip } from "@/features/slips/components/payment-slip";
import { SaveSlipButton } from "@/features/slips/components/save-slip-button";
import { getSlipForCustomer } from "@/features/slips/services/slip.service";
import { parseId } from "@/shared/utils/request";
import Link from "next/link";

type SlipParams = { params: Promise<{ slug: string; id: string }> };

export const metadata = { title: "สลิปการชำระเงิน", robots: { index: false, follow: false } };

export default function CustomerSlipPage({ params }: SlipParams) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}

/** A customer's own slip, behind their login. The shareable link lives at /slip/<token>. */
async function Content({ params }: SlipParams) {
  const { slug, id } = await params;
  const shop = await requireActiveShop(slug);
  const customerId = await getCustomerId();
  if (customerId === null) redirect(shopRoutes(slug).login);
  const depositId = parseId(id);
  const slip = depositId === null ? null : await getSlipForCustomer(shop.id, customerId, depositId);
  if (!slip) notFound();

  return (
    <CustomerPortalShell shop={shop}>
      <div className="w-full max-w-[420px] space-y-5">
        <PaymentSlip id="slip-print" data={slip} />
        <div className="flex items-center justify-center gap-2">
          <SaveSlipButton data={slip} />
          <Link
            href={shopRoutes(slug).wallet}
            className="inline-flex h-9 items-center rounded-xl bg-ink px-4 text-xs font-medium text-white"
          >
            กลับ
          </Link>
        </div>
      </div>
    </CustomerPortalShell>
  );
}
