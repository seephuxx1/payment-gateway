import type { ReactNode } from "react";
import { getAccess } from "@/features/auth/services/merchant-session.service";
import { getMoneyCheck } from "@/features/line";
import { redirect } from "next/navigation";
import { ROUTES } from "@/config/constants";
import { getNotifications, getShellCounts } from "../services/shell.service";
import { PanelShell } from "./panel-shell";
import { PendingApproval } from "./pending-approval";

export async function PanelFrame({ children }: { children: ReactNode }) {
  const access = await getAccess({ allowPending: true });
  if (!access) redirect(ROUTES.adminLogin);
  if (access.merchant.status === "pending") return <PendingApproval shopName={access.merchant.name} />;

  const [moneyCheck, counts, notifications] = await Promise.all([
    getMoneyCheck(access.merchant.id),
    getShellCounts(access.merchant.id, access.can),
    getNotifications(access.merchant.id, access.can),
  ]);

  return (
    <PanelShell
      shop={{ name: access.merchant.name, slug: access.merchant.slug }}
      user={{ name: access.member.name, role: access.roleName }}
      permissions={[...access.permissions]}
      counts={counts}
      notifications={notifications}
      moneyCheck={moneyCheck}
    >
      {children}
    </PanelShell>
  );
}
