import { Suspense } from "react";
import { ROUTES } from "@/config/constants";
import { getMerchantSession } from "../services/merchant-session.service";

async function BackLink({ merchantId }: { merchantId: number }) {
  const merchant = await getMerchantSession();
  if (!merchant || merchant.id !== merchantId) return null;
  return (
    <a
      href={ROUTES.admin}
      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-medium text-white shadow-soft transition hover:bg-black/80"
    >
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-none stroke-current stroke-2" aria-hidden>
        <path d="M15 6l-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      กลับหลังบ้าน
    </a>
  );
}

export function AdminBackLink({ merchantId }: { merchantId: number }) {
  return (
    <Suspense fallback={null}>
      <BackLink merchantId={merchantId} />
    </Suspense>
  );
}
