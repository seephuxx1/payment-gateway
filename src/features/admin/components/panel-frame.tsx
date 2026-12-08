import type { ReactNode } from "react";
import { requireMerchant } from "@/features/auth/services/merchant-session.service";
import { PanelShell } from "./panel-shell";

export async function PanelFrame({ children }: { children: ReactNode }) {
  const merchant = await requireMerchant();
  return <PanelShell shop={{ name: merchant.name, slug: merchant.slug }}>{children}</PanelShell>;
}
