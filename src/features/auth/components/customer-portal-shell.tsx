import type { ReactNode } from "react";
import { CustomerShell } from "@/shared/ui/customer-shell";
import { AdminBackLink } from "./admin-back-link";

export function CustomerPortalShell({
  shop,
  children,
}: {
  shop: { id: number; slug: string; name: string };
  children: ReactNode;
}) {
  return (
    <CustomerShell shop={shop} headerRight={<AdminBackLink merchantId={shop.id} />}>
      {children}
    </CustomerShell>
  );
}
